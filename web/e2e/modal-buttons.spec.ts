import { expect, test, type Page, type Route } from '@playwright/test'

const existingFolder = { id: 'folder-quarterly', name: 'Quarterly reports', documentCount: 0, updatedAt: '2026-12-01T10:00:00Z' }
const pageOf = (items: unknown[]) => ({ items, total: items.length, page: 0, size: 25 })

async function respond(route: Route, status: number, body: unknown) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

async function mockApi(page: Page) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const endpoint = url.pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (endpoint === '/auth/refresh') return respond(route, 401, { message: 'No active session' })
    if (endpoint === '/auth/login') return respond(route, 200, {
      accessToken: 'synthetic-test-token', expiresIn: 900,
      user: { id: 'admin-1', name: 'Alex Example', email: 'alex@example.test', role: 'ADMIN', organizationName: 'Demo workspace' },
    })
    if (endpoint === '/workspace/summary') return respond(route, 200, { storageUsedBytes: 0, storageLimitBytes: 1_073_741_824, trashCount: 0, theme: 'LIGHT' })
    if (endpoint === '/dashboard') return respond(route, 200, {
      totalDocuments: 0, activeDocuments: 0, archivedDocuments: 0, storageUsedBytes: 0,
      storageLimitBytes: 1_073_741_824, totalUsers: 1, recentDocuments: [], monthlyUploads: [], categoryCounts: [], fileTypeCounts: [],
    })
    if (endpoint === '/audit') return respond(route, 200, pageOf([]))
    if (endpoint === '/notifications') return respond(route, 200, { page: pageOf([]), unreadCount: 0 })
    if (endpoint === '/categories') return respond(route, 200, [{ id: 'general', name: 'General' }])
    if (endpoint === '/folders' && method === 'GET') return respond(route, 200, pageOf([existingFolder]))
    if (endpoint === '/folders' && method === 'POST') return respond(route, 201, { id: 'folder-new', name: 'New folder', documentCount: 0, updatedAt: '2026-12-04T10:00:00Z' })
    if (endpoint === '/users' && method === 'GET') return respond(route, 200, { ...pageOf([{ id: 'admin-1', name: 'Alex Example', email: 'alex@example.test', role: 'ADMIN', active: true, createdAt: '2026-11-01T10:00:00Z' }]), size: 25 })
    if (endpoint === '/documents') return respond(route, 200, pageOf([]))
    return respond(route, 200, {})
  })
}

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Work email').fill('alex@example.test')
  await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword123!')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
}

async function expectFooterLayout(page: Page, modalName: string | RegExp, destructive = false) {
  const modal = page.getByRole('dialog', { name: modalName }).or(page.getByRole('alertdialog', { name: modalName }))
  await expect(modal).toBeVisible()
  const footer = modal.locator('.cv-dialog__footer')
  const buttons = footer.locator('button.ui-button')
  expect(await buttons.count()).toBeGreaterThan(0)
  const layout = await footer.evaluate((element) => {
    const style = getComputedStyle(element)
    return { justifyContent: style.justifyContent, gap: style.columnGap }
  })
  expect(layout.justifyContent).toMatch(/^(flex-end|flow-end)$/)
  expect(layout.gap).toBe('10px')

  for (const button of await buttons.all()) {
    const details = await button.evaluate((element) => {
      const style = getComputedStyle(element)
      return {
        text: element.textContent?.trim(),
        display: style.display,
        direction: style.flexDirection,
        wrap: style.flexWrap,
        whiteSpace: style.whiteSpace,
        shrink: style.flexShrink,
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        footerWidth: element.parentElement!.getBoundingClientRect().width,
        scrollWidth: element.scrollWidth,
        horizontalPadding: Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight),
        horizontalBorder: Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.borderRightWidth),
        icons: element.querySelectorAll('svg').length,
        inlineFlexClass: element.classList.contains('inline-flex'),
      }
    })
    expect(details.text).toBeTruthy()
    // A button inside the flex footer is blockified by CSS, so browsers may report computed display "flex".
    expect(['inline-flex', 'flex']).toContain(details.display)
    expect(details.inlineFlexClass).toBe(true)
    expect(details.direction).toBe('row')
    expect(details.wrap).toBe('nowrap')
    expect(details.whiteSpace).toBe('nowrap')
    expect(details.shrink).toBe('0')
    expect(Math.abs(details.height - 40)).toBeLessThanOrEqual(0.1)
    expect(details.width).toBeLessThan(details.footerWidth)
    expect(details.width).toBeLessThanOrEqual(details.scrollWidth + details.horizontalBorder + 2)
    expect(details.width).toBeGreaterThanOrEqual(details.scrollWidth + details.horizontalBorder - 2)
    expect(details.icons).toBe(0)
  }

  if (destructive) {
    await expect(buttons.last()).toHaveClass(/bg-danger/)
  }
}

test('modal action buttons are text-only, compact and consistent at desktop, tablet and mobile widths', async ({ page }) => {
  await mockApi(page)
  await signIn(page)

  await page.getByRole('link', { name: 'Folders' }).click()
  for (const theme of ['light', 'dark']) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate((nextTheme) => { document.documentElement.dataset.theme = nextTheme }, theme)
      await page.getByRole('button', { name: 'New folder' }).click()
      await expectFooterLayout(page, 'Create folder')
      const createDialog = page.getByRole('dialog', { name: 'Create folder' })
      const folderName = createDialog.getByLabel('New folder name')
      const createButton = createDialog.getByRole('button', { name: 'Create folder' })
      await expect(folderName).toBeVisible()
      await expect(createButton).toBeDisabled()
      await folderName.fill('Quarterly reports')
      await expect(createButton).toBeEnabled()
      if (theme === 'light' && width === 360) await page.screenshot({ path: 'test-results/modal-create-folder-mobile.png' })
      await createDialog.getByRole('button', { name: 'Cancel' }).click()
    }
  }

  for (const theme of ['light', 'dark']) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate((nextTheme) => { document.documentElement.dataset.theme = nextTheme }, theme)
      await page.getByRole('button', { name: 'Folder actions for Quarterly reports' }).click()
      await page.getByRole('menuitem', { name: 'Rename' }).click()
      await expectFooterLayout(page, 'Rename folder')
      await page.getByRole('dialog', { name: 'Rename folder' }).getByRole('button', { name: 'Cancel' }).click()

      await page.getByRole('button', { name: 'Folder actions for Quarterly reports' }).click()
      await page.getByRole('menuitem', { name: 'Delete folder' }).click()
      await expectFooterLayout(page, 'Delete folder?', true)
      await page.getByRole('alertdialog', { name: 'Delete folder?' }).getByRole('button', { name: 'Cancel' }).click()
    }
  }

  await page.getByRole('link', { name: 'All documents' }).click()
  for (const theme of ['light', 'dark']) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate((nextTheme) => { document.documentElement.dataset.theme = nextTheme }, theme)
      await page.getByRole('button', { name: 'Upload files' }).click()
      await expectFooterLayout(page, 'Upload documents')
      await page.getByRole('dialog', { name: 'Upload documents' }).getByRole('button', { name: 'Cancel' }).click()
    }
  }

  await page.getByRole('link', { name: 'People' }).click()
  for (const theme of ['light', 'dark']) {
    for (const width of [360, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      await page.evaluate((nextTheme) => { document.documentElement.dataset.theme = nextTheme }, theme)
      await page.getByRole('button', { name: 'Add member' }).click()
      await expectFooterLayout(page, 'Add member')
      if (theme === 'dark' && width === 1280) await page.screenshot({ path: 'test-results/modal-add-member-desktop.png' })
      await page.getByRole('dialog', { name: 'Add member' }).getByRole('button', { name: 'Cancel' }).click()
    }
  }
})
