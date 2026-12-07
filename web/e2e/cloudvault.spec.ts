import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { deflateSync } from 'node:zlib'
import path from 'node:path'

const baseURL = process.env.CLOUDVAULT_BASE_URL || 'http://localhost:8081'
const email = process.env.CLOUDVAULT_TEST_EMAIL || 'admin@cloudvault.local'
const password = process.env.CLOUDVAULT_TEST_PASSWORD

function pngChunk(type: string, data: Buffer) {
  const name = Buffer.from(type)
  const body = Buffer.concat([name, data])
  let crc = 0xffffffff
  for (const byte of body) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0)
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  return Buffer.concat([length, body, checksum])
}

function createTinyPng(seed: number) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(1, 0)
  header.writeUInt32BE(1, 4)
  header[8] = 8
  header[9] = 2
  const color = Buffer.from([seed & 0xff, (seed >>> 8) & 0xff, (seed >>> 16) & 0xff])
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.concat([Buffer.from([0]), color]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

async function signIn(page: Page) {
  if (!password) throw new Error('Set CLOUDVAULT_TEST_PASSWORD to the local demo password before running Playwright.')
  await page.goto('/login')
  const loginResponse = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST')
  await page.getByLabel('Work email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const response = await loginResponse
  expect(response.ok()).toBeTruthy()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  return (await response.json()).accessToken as string
}

async function waitForDashboard(page: Page) {
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(page.locator('.loading-state')).toHaveCount(0)
  await expect(page.locator('.storage-card p')).toContainText('of')
}

test('sign in, upload, preview, version, archive, restore, and trash a document', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const accessToken = await signIn(page)
  const uploadBytes = createTinyPng((Date.now() + testInfo.retry * 0x9e3779b1) >>> 0)
  const versionBytes = createTinyPng((Date.now() + testInfo.retry * 0x6d2b79f5 + 1) >>> 0)
  const fileName = `cloudvault-e2e-${Date.now()}.png`
  let documentId: string | undefined
  let folderId: string | undefined

  try {
    const screenshotDirectory = path.resolve(process.cwd(), 'test-results/screenshots')
    await mkdir(screenshotDirectory, { recursive: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await waitForDashboard(page)
    await page.getByText('Welcome back', { exact: true }).waitFor({ state: 'detached' })
    await page.screenshot({ path: path.join(screenshotDirectory, 'cloudvault-dashboard-desktop.png'), fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await waitForDashboard(page)
    await expect(page.locator('.sidebar')).not.toBeInViewport()
    const mobileWidth = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      offenders: Array.from(document.body.querySelectorAll<HTMLElement>('*')).map((element) => {
        const rect = element.getBoundingClientRect()
        return { tag: element.tagName, className: element.className.toString().slice(0, 80), left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) }
      }).filter((element) => element.width > 0 && element.right > window.innerWidth + 1 && element.left < window.innerWidth).sort((a, b) => b.right - a.right).slice(0, 8),
    }))
    expect(mobileWidth.document, JSON.stringify(mobileWidth)).toBeLessThanOrEqual(390)
    await page.screenshot({ path: path.join(screenshotDirectory, 'cloudvault-dashboard-mobile.png'), fullPage: true })
    await page.setViewportSize({ width: 1440, height: 1000 })

    await page.getByRole('link', { name: 'Folders' }).click()
    await page.getByRole('button', { name: 'New folder' }).click()
    const folderName = `e2e-${Date.now()}`
    await page.getByLabel('New folder name').fill(folderName)
    const folderResponse = page.waitForResponse((response) => response.url().endsWith('/api/v1/folders') && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'Create folder' }).click()
    const createdFolder = await folderResponse
    expect(createdFolder.status()).toBe(201)
    folderId = (await createdFolder.json()).id as string
    await expect(page.getByRole('link', { name: new RegExp(folderName) })).toBeVisible()

    await page.getByRole('link', { name: 'All documents' }).click()
    await page.getByRole('button', { name: 'Upload files' }).click()
    const uploadResponse = page.waitForResponse((response) => response.url().endsWith('/api/v1/documents') && response.request().method() === 'POST')
    await page.locator('input[type="file"]').setInputFiles({ name: fileName, mimeType: 'image/png', buffer: uploadBytes })
    await page.getByRole('button', { name: 'Upload 1 file', exact: true }).click()
    const uploaded = await uploadResponse
    expect(uploaded.status()).toBe(201)
    documentId = (await uploaded.json()).id as string
    await expect(page.getByRole('row', { name: new RegExp(fileName) })).toBeVisible()
    await page.getByRole('button', { name: fileName, exact: true }).click()
    await expect(page.getByRole('heading', { name: fileName })).toBeVisible()
    const preview = page.getByRole('img', { name: fileName })
    await expect(preview).toBeVisible()
    await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1)
    const downloaded = await page.request.get(`${baseURL}/api/v1/documents/${documentId}/content`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(downloaded.status()).toBe(200)
    expect(await downloaded.body()).toEqual(uploadBytes)

    const versionResponse = page.waitForResponse((response) => response.url().includes(`/api/v1/documents/${documentId}/versions`) && response.request().method() === 'POST')
    const versionInput = page.locator('input[type="file"]').last()
    await versionInput.setInputFiles({ name: fileName, mimeType: 'image/png', buffer: versionBytes })
    await page.getByRole('button', { name: 'Upload new version' }).click()
    expect((await versionResponse).status()).toBe(200)
    await expect(page.getByText('v2', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Archive' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Document preview' }).getByText('Archived', { exact: true })).toBeVisible()
    const restoreResponse = page.waitForResponse((response) => response.url().endsWith(`/api/v1/documents/${documentId}/restore`) && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'Restore', exact: true }).first().click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Restore', exact: true }).click()
    expect((await restoreResponse).ok()).toBeTruthy()
    await expect(page.getByRole('region', { name: 'Document preview' }).getByText('Active', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Move to trash' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Move to trash', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Document preview' }).getByText('In trash', { exact: true })).toBeVisible()
    const restoreTrashResponse = page.waitForResponse((response) => response.url().endsWith(`/api/v1/documents/${documentId}/restore-trash`) && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'Restore', exact: true }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Restore', exact: true }).click()
    expect((await restoreTrashResponse).ok()).toBeTruthy()
    await expect(page.getByRole('region', { name: 'Document preview' }).getByText('Active', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Move to trash' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Move to trash', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Document preview' }).getByText('In trash', { exact: true })).toBeVisible()

    const purge = await page.request.delete(`${baseURL}/api/v1/documents/${documentId}/purge`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(purge.status()).toBe(204)
    documentId = undefined
    expect(pageErrors).toEqual([])
  } finally {
    try {
      if (documentId) {
        const authorization = { Authorization: `Bearer ${accessToken}` }
        const current = await page.request.get(`${baseURL}/api/v1/documents/${documentId}`, { headers: authorization, timeout: 5000 })
        if (current.ok()) {
          const record = await current.json() as { status?: string }
          if (record.status !== 'TRASHED') {
            await page.request.post(`${baseURL}/api/v1/documents/${documentId}/trash`, { headers: authorization, timeout: 5000 })
          }
          await page.request.delete(`${baseURL}/api/v1/documents/${documentId}/purge`, { headers: authorization, timeout: 5000 })
        }
      }
      if (folderId) {
        await page.request.delete(`${baseURL}/api/v1/folders/${folderId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
          timeout: 5000,
        })
      }
    } catch {
      // Keep cleanup failures from hiding the browser action that originally failed.
    }
  }
})
