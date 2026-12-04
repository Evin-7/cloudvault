import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const baseURL = process.env.CLOUDVAULT_BASE_URL || 'http://localhost:8081'
const email = process.env.CLOUDVAULT_TEST_EMAIL || 'admin@cloudvault.local'
const password = process.env.CLOUDVAULT_TEST_PASSWORD
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaHAAAAFEAMERbpc7AAAAAElFTkSuQmCC', 'base64')
const secondPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', 'base64')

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

test('sign in, upload, preview, version, archive, restore, and trash a document', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  const accessToken = await signIn(page)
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
    await page.locator('input[type="file"]').setInputFiles({ name: fileName, mimeType: 'image/png', buffer: tinyPng })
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
    expect(await downloaded.body()).toEqual(tinyPng)

    const versionResponse = page.waitForResponse((response) => response.url().includes(`/api/v1/documents/${documentId}/versions`) && response.request().method() === 'POST')
    const versionInput = page.locator('input[type="file"]').last()
    await versionInput.setInputFiles({ name: fileName, mimeType: 'image/png', buffer: secondPng })
    expect((await versionResponse).status()).toBe(200)
    await expect(page.getByText('v2', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Archive' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Archive', exact: true }).click()
    await expect(page.getByText('Archived', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Restore', exact: true }).first().click()
    await expect(page.getByText('Active', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: 'Move to trash' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Move to trash', exact: true }).click()
    await expect(page.getByText('In trash', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Restore', exact: true }).click()
    await expect(page.getByText('Active', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Move to trash' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Move to trash', exact: true }).click()
    await expect(page.getByText('In trash', { exact: true })).toBeVisible()

    const purge = await page.request.delete(`${baseURL}/api/v1/documents/${documentId}/purge`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
    expect(purge.status()).toBe(204)
    documentId = undefined
    expect(pageErrors).toEqual([])
  } finally {
    if (documentId) {
      const authorization = { Authorization: `Bearer ${accessToken}` }
      const current = await page.request.get(`${baseURL}/api/v1/documents/${documentId}`, { headers: authorization })
      if (current.ok()) {
        const record = await current.json() as { status?: string }
        if (record.status !== 'TRASHED') {
          await page.request.post(`${baseURL}/api/v1/documents/${documentId}/trash`, { headers: authorization })
        }
        await page.request.delete(`${baseURL}/api/v1/documents/${documentId}/purge`, { headers: authorization })
      }
    }
    if (folderId) {
      await page.request.delete(`${baseURL}/api/v1/folders/${folderId}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
    }
  }
})
