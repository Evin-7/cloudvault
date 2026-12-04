import { expect, test, type Page, type Route } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const screenshotDirectory = path.resolve(process.cwd(), 'test-results/screenshots')
const member = { id: 'member-2', name: 'Jordan Sample', email: 'jordan@example.test', role: 'EMPLOYEE', active: true, createdAt: '2026-11-20T10:00:00Z' }
const categories = ['Contracts', 'Finance', 'Operations', 'People', 'Policies'].map((name, index) => ({ id: `category-${index + 1}`, name }))
const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgaHAAAAFEAMERbpc7AAAAAElFTkSuQmCC', 'base64')

async function fulfill(route: Route, status: number, body: unknown) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

async function mockApi(page: Page) {
  let newMemberAdded = false
  let addMemberAttempt = 0
  const document = {
    id: 'doc-safe-test', name: 'Synthetic guide.png', contentType: 'image/png', size: tinyPng.byteLength,
    status: 'ACTIVE', category: 'Contracts', createdAt: '2026-12-01T10:00:00Z', starred: false,
    legalHold: false, tags: [], version: 1,
  }

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const endpoint = url.pathname.replace('/api/v1', '')
    const method = route.request().method()
    if (endpoint === '/auth/refresh') return fulfill(route, 401, { message: 'No active session' })
    if (endpoint === '/auth/login') return fulfill(route, 200, {
      accessToken: 'synthetic-test-token', expiresIn: 900,
      user: { id: 'admin-1', name: 'Alex Example', email: 'alex@example.test', role: 'ADMIN', organizationName: 'Demo workspace' },
    })
    if (endpoint === '/workspace/summary') return fulfill(route, 200, { storageUsedBytes: 2048, storageLimitBytes: 1_073_741_824, trashCount: 0, theme: 'LIGHT' })
    if (endpoint === '/notifications') return fulfill(route, 200, { unreadCount: 0, page: { items: [], total: 0, page: 0, size: 8 } })
    if (endpoint === '/users/me' && method === 'PATCH') return fulfill(route, 200, {
      accessToken: 'synthetic-test-token', expiresIn: 900,
      user: { id: 'admin-1', name: route.request().postDataJSON().name, email: 'alex@example.test', role: 'ADMIN', organizationName: 'Demo workspace' },
    })
    if (endpoint === '/auth/change-password' && method === 'POST') return route.fulfill({ status: 204 })
    if (endpoint === '/settings' && method === 'GET') return fulfill(route, 200, { organizationName: 'Demo workspace', theme: 'DARK', storageLimitBytes: 1_073_741_824, notificationsEnabled: true })
    if (endpoint === '/settings' && method === 'PUT') return fulfill(route, 200, route.request().postDataJSON())
    if (endpoint === '/dashboard') return fulfill(route, 200, {
      totalDocuments: 4, activeDocuments: 4, archivedDocuments: 0, storageUsedBytes: 2048,
      storageLimitBytes: 1_073_741_824, totalUsers: newMemberAdded ? 3 : 2, recentDocuments: [],
      monthlyUploads: [{ month: 'Dec', count: 2 }], categoryCounts: [{ name: 'Contracts', count: 4 }], fileTypeCounts: [],
    })
    if (endpoint === '/audit') return fulfill(route, 200, { items: [], total: 0, page: 0, size: 5 })
    if (endpoint === '/categories') return fulfill(route, 200, categories)
    if (endpoint === '/retention') return fulfill(route, 200, {
      items: categories.map((category, index) => ({ id: `policy-${index}`, category: category.name, retentionDays: 365, enabled: index % 2 === 0, updatedAt: '2026-12-01T10:00:00Z' })),
      total: categories.length, page: 0, size: 100,
    })
    if (endpoint.startsWith('/retention/') && method === 'PUT') return fulfill(route, 200, { id: 'policy-0', category: decodeURIComponent(endpoint.slice('/retention/'.length)), retentionDays: 365, enabled: true, updatedAt: '2026-12-04T10:00:00Z' })
    if (endpoint === '/users' && method === 'GET') return fulfill(route, 200, {
      items: [{ id: 'admin-1', name: 'Alex Example', email: 'alex@example.test', role: 'ADMIN', active: true, createdAt: '2026-11-01T10:00:00Z' }, member, ...(newMemberAdded ? [{ id: 'member-3', name: 'Taylor Test', email: 'taylor@example.test', role: 'VIEWER', active: true, createdAt: '2026-12-04T10:00:00Z' }] : [])],
      total: newMemberAdded ? 3 : 2, page: Number(url.searchParams.get('page') ?? 0), size: 25,
    })
    if (endpoint === '/users' && method === 'POST') {
      addMemberAttempt += 1
      if (addMemberAttempt === 1) return fulfill(route, 400, { message: 'Email already registered' })
      newMemberAdded = true
      return fulfill(route, 201, { id: 'member-3', name: 'Taylor Test', email: 'taylor@example.test', role: 'VIEWER', active: true })
    }
    if (endpoint === '/documents' && method === 'GET') return fulfill(route, 200, { items: [document], total: 1, page: 0, size: 10 })
    if (endpoint === '/documents/doc-safe-test' && method === 'GET') return fulfill(route, 200, document)
    if (endpoint === '/documents/doc-safe-test/versions') return fulfill(route, 200, [])
    if (endpoint === '/folders') return fulfill(route, 200, { items: [], total: 0, page: 0, size: 100 })
    if (endpoint === '/documents/doc-safe-test/content' && method === 'GET') return route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng })
    return fulfill(route, 200, {})
  })
}

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Work email').fill('alex@example.test')
  await page.getByLabel('Password', { exact: true }).fill('SyntheticPassword123!')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await expect(page.locator('.page-loading-indicator')).toHaveCount(0)
  const welcome = page.getByText('Welcome back', { exact: true })
  await welcome.waitFor({ state: 'visible' })
  await page.locator('[data-sonner-toast]').filter({ hasText: 'Welcome back' }).locator('[data-close-button]').click()
  await expect(welcome).toBeHidden()
}

async function dismissToasts(page: Page) {
  await page.locator('[data-sonner-toast] [data-close-button]').evaluateAll((buttons) => {
    buttons.forEach((button) => (button as HTMLButtonElement).click())
  })
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
}

async function expectNoVisibleNativeSelect(page: Page) {
  const visibleControls = await page.locator('select').evaluateAll((elements) => elements.filter((element) => {
    const bounds = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    return !element.hasAttribute('aria-hidden') && bounds.width > 8 && bounds.height > 8 && style.display !== 'none' && style.visibility !== 'hidden'
  }).length)
  expect(visibleControls).toBe(0)
}

test('People forms, themed role controls and snackbar recovery', async ({ page }) => {
  await mockApi(page)
  await mkdir(screenshotDirectory, { recursive: true })
  await signIn(page)

  const typography = await page.evaluate(async () => {
    await document.fonts.ready
    return {
      family: getComputedStyle(document.body).fontFamily,
      loaded: Array.from(document.fonts).some((font) => font.family.replaceAll('"', '') === 'Noto Sans Variable' && font.status === 'loaded'),
      bodyWeight: getComputedStyle(document.body).fontWeight,
      headingWeight: getComputedStyle(document.querySelector('.page-heading h1')!).fontWeight,
      buttonWeight: getComputedStyle(document.querySelector('.button')!).fontWeight,
    }
  })
  expect(typography.family).toContain('Noto Sans Variable')
  expect(typography.loaded).toBe(true)
  expect(typography).toMatchObject({ bodyWeight: '400', headingWeight: '600', buttonWeight: '500' })
  await page.getByRole('link', { name: 'People' }).click()
  await expect(page.getByRole('heading', { name: 'People' })).toBeVisible()
  await expectNoVisibleNativeSelect(page)
  await expect(page.getByText('2 members', { exact: true })).toBeVisible()

  const roleFilter = page.getByRole('combobox', { name: 'Filter by role' })
  await roleFilter.click()
  await expect(page.getByRole('option', { name: 'Manager' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('option', { name: 'Manager' })).toBeHidden()
  await expect(roleFilter).toBeFocused()
  await roleFilter.click()
  await page.getByRole('option', { name: 'Manager' }).click()
  await expect(roleFilter).toContainText('Manager')

  await page.screenshot({ path: path.join(screenshotDirectory, 'people-desktop.png'), fullPage: true })
  await page.getByRole('button', { name: 'Add member' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add member' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Full name')).toBeVisible()
  await expect(dialog.getByLabel('Temporary password')).toBeVisible()
  const addButton = dialog.getByRole('button', { name: 'Add member' })
  const buttonLayout = await addButton.evaluate((element) => ({
    display: getComputedStyle(element).display,
    direction: getComputedStyle(element).flexDirection,
    whiteSpace: getComputedStyle(element).whiteSpace,
    iconCount: element.querySelectorAll('svg').length,
    width: element.getBoundingClientRect().width,
    footerWidth: element.parentElement!.getBoundingClientRect().width,
  }))
  expect(buttonLayout.display).toMatch(/^(flex|inline-flex)$/)
  expect(buttonLayout).toMatchObject({ direction: 'row', whiteSpace: 'nowrap', iconCount: 0 })
  expect(buttonLayout.width).toBeLessThan(buttonLayout.footerWidth)
  await expect.poll(() => dialog.evaluate((element) => getComputedStyle(element).opacity)).toBe('1')
  const modalBackground = await dialog.evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(modalBackground).not.toBe('rgba(0, 0, 0, 0)')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await expect.poll(() => dialog.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(30, 41, 59)')
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await expect.poll(() => dialog.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)')
  const roleSelector = dialog.getByRole('combobox', { name: 'New member role' })
  await roleSelector.click()
  await page.getByRole('option', { name: 'Viewer' }).click()
  await expect(roleSelector).toContainText('Viewer')
  await expectNoVisibleNativeSelect(page)

  await dialog.getByLabel('Full name').fill('Taylor Test')
  await dialog.getByLabel('Work email').fill('taylor@example.test')
  await dialog.getByLabel('Temporary password').fill('SyntheticPassword123!')
  await dialog.getByRole('button', { name: 'Add member' }).click()
  await expect(page.getByText('That request could not be completed. Check the information and try again.')).toBeVisible()
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Full name')).toHaveValue('Taylor Test')
  await expect(dialog.getByLabel('Work email')).toHaveValue('taylor@example.test')
  const layers = await page.evaluate(() => ({
    toast: Number(getComputedStyle(document.querySelector('[data-sonner-toaster]')!).zIndex),
    toastBackground: getComputedStyle(document.querySelector('[data-sonner-toast]')!).backgroundColor,
    dialog: Number(getComputedStyle(document.querySelector('.cv-dialog__content')!).zIndex),
  }))
  expect(layers.toast).toBeGreaterThan(layers.dialog)
  expect(layers.toastBackground).not.toBe('rgba(0, 0, 0, 0)')
  await page.screenshot({ path: path.join(screenshotDirectory, 'people-add-member-error.png'), fullPage: true })

  await dialog.getByRole('button', { name: 'Add member' }).click()
  await expect(page.getByText('Member added')).toBeVisible()
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(1)
  await expect(page.getByRole('dialog', { name: 'Add member' })).toHaveCount(0)
  await expect(page.getByText('3 members', { exact: true })).toBeVisible()
  await dismissToasts(page)

  for (const width of [320, 360, 375, 390, 414, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `horizontal overflow at ${width}px`).toBeLessThanOrEqual(width)
    if (width <= 760) await expect.poll(() => page.locator('.sidebar').evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(0)
    await page.getByRole('button', { name: 'Add member' }).click()
    const responsiveDialog = page.getByRole('dialog', { name: 'Add member' })
    await expect(responsiveDialog).toBeVisible()
    const dialogBounds = await responsiveDialog.boundingBox()
    expect(dialogBounds).not.toBeNull()
    expect(dialogBounds!.x).toBeGreaterThanOrEqual(0)
    expect(dialogBounds!.y).toBeGreaterThanOrEqual(0)
    expect(dialogBounds!.x + dialogBounds!.width).toBeLessThanOrEqual(width)
    expect(dialogBounds!.y + dialogBounds!.height).toBeLessThanOrEqual(844)
    if (width <= 420) expect(dialogBounds!.width).toBe(width - 32)
    if (width === 390) await page.screenshot({ path: path.join(screenshotDirectory, 'people-mobile-dialog.png') })
    await responsiveDialog.press('Escape')
    await expect(responsiveDialog).toHaveCount(0)
  }
})

test('retention cards stay readable and separate at desktop and mobile widths', async ({ page }) => {
  await mockApi(page)
  await mkdir(screenshotDirectory, { recursive: true })
  await signIn(page)
  await page.getByRole('link', { name: 'Retention' }).click()
  await expect(page.getByRole('heading', { name: 'Retention policies' })).toBeVisible()
  const cards = page.locator('.retention-card')
  await expect(cards).toHaveCount(5)
  const firstSave = cards.first().getByRole('button', { name: 'Save policy' })
  await expect(firstSave).toBeDisabled()
  await cards.first().getByRole('checkbox').uncheck()
  await expect(firstSave).toBeEnabled()
  const saveRequest = page.waitForRequest((request) => request.url().endsWith('/api/v1/retention/Contracts') && request.method() === 'PUT')
  await firstSave.click()
  const saved = await saveRequest
  expect(saved.postDataJSON()).toEqual({ retentionDays: 365, enabled: false })
  await expect(page.getByText('Retention policy saved')).toBeVisible()
  await dismissToasts(page)

  for (const width of [360, 390, 768, 1024, 1280, 1440, 1536, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    if (width <= 420) {
      await expect.poll(() => page.locator('.sidebar').evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(0)
    }
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(documentWidth, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(width)
    if (width <= 420) {
      const mainColumn = await page.locator('.main-column').boundingBox()
      expect(mainColumn?.x, `content should start at the viewport edge at ${width}px`).toBe(0)
      expect(mainColumn?.width, `content should fill the viewport at ${width}px`).toBe(width)
    }
    for (const card of await cards.all()) {
      const layout = await card.evaluate((element) => {
        const label = element.querySelector('.switch-label span')!
        const checkbox = element.querySelector('.switch-label input')!
        const footer = element.querySelector('.retention-card-footer')!
        const button = footer.querySelector('button')!
        const labelBox = label.getBoundingClientRect()
        const checkboxBox = checkbox.getBoundingClientRect()
        const footerBox = footer.getBoundingClientRect()
        const buttonBox = button.getBoundingClientRect()
        return {
          text: label.textContent?.trim(),
          labelOverflow: label.scrollHeight > label.clientHeight + 1,
          checkboxSeparateFromFooter: checkboxBox.bottom <= footerBox.top,
          buttonSeparateFromLabel: labelBox.bottom <= buttonBox.top,
          compactButton: buttonBox.width < element.getBoundingClientRect().width - 40,
        }
      })
      expect(layout.text).toBe('Enable automatic archiving')
      expect(layout.labelOverflow).toBe(false)
      expect(layout.checkboxSeparateFromFooter).toBe(true)
      expect(layout.buttonSeparateFromLabel).toBe(true)
      expect(layout.compactButton).toBe(true)
    }
    if (width === 1440) {
      await page.setViewportSize({ width, height: 1250 })
      await page.screenshot({ path: path.join(screenshotDirectory, 'retention-desktop.png'), fullPage: true })
    }
    if (width === 390) {
      await page.setViewportSize({ width, height: 1600 })
      await page.screenshot({ path: path.join(screenshotDirectory, 'retention-mobile.png'), fullPage: true })
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(page.locator('.app-shell')).toHaveClass(/sidebar-collapsed/)
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    if (width <= 420) await expect.poll(() => page.locator('.sidebar').evaluate((element) => element.getBoundingClientRect().right)).toBeLessThanOrEqual(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `collapsed sidebar overflow at ${width}px`).toBeLessThanOrEqual(width)
    for (const card of await cards.all()) {
      const content = await card.evaluate((element) => ({
        label: element.querySelector('.switch-label span')!.getBoundingClientRect(),
        button: element.querySelector('.retention-card-footer button')!.getBoundingClientRect(),
      }))
      expect(content.label.width).toBeGreaterThan(100)
      expect(content.button.top).toBeGreaterThanOrEqual(content.label.bottom)
    }
  }
})

test('custom date picker supports month/year navigation and sends an ISO filter value', async ({ page }) => {
  await mockApi(page)
  await signIn(page)
  await page.getByRole('link', { name: 'All documents' }).click()
  await page.getByRole('button', { name: 'Filter documents' }).click()
  await expect(page.locator('input[type="date"]')).toHaveCount(0)

  await page.getByRole('button', { name: 'From date' }).click()
  const calendar = page.getByRole('dialog', { name: 'Choose from date' })
  await expect(calendar).toBeVisible()
  await calendar.getByRole('button', { name: /Choose month and year/ }).click()
  const year = calendar.getByRole('spinbutton', { name: 'Calendar year' })
  await year.fill('2025')
  await calendar.getByRole('button', { name: 'Jan', exact: true }).click()
  const filteredRequest = page.waitForRequest((request) => {
    const url = new URL(request.url())
    return url.pathname.endsWith('/api/v1/documents') && url.searchParams.get('createdAfter') === '2025-01-15T00:00:00Z'
  })
  await calendar.getByRole('button', { name: /January 15.*2025/ }).click()
  await filteredRequest
  await expect(page.getByRole('button', { name: 'From date' })).toContainText('15/01/2025')
})

test('dashboard renders a complete single-category ring and six activity months', async ({ page }) => {
  await mockApi(page)
  await mkdir(screenshotDirectory, { recursive: true })
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Document activity' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'By category' })).toBeVisible()
  await dismissToasts(page)
  await expect(page.locator('.chart-area .recharts-xAxis .recharts-cartesian-axis-tick')).toHaveCount(6)
  await expect(page.locator('.donut-wrap svg path')).toHaveCount(1)
  const activityCurve = await page.locator('.chart-area .recharts-area-curve').boundingBox()
  expect(activityCurve?.height).toBeGreaterThan(15)
  const categoryRing = await page.locator('.donut-wrap .recharts-pie-sector path').boundingBox()
  expect(categoryRing?.height).toBeGreaterThan(140)
  await page.screenshot({ path: path.join(screenshotDirectory, 'dashboard-desktop.png'), fullPage: true })
})

test('authenticated image preview loads from a private API blob', async ({ page }) => {
  await mockApi(page)
  await signIn(page)
  await page.getByRole('link', { name: 'All documents' }).click()
  await page.getByRole('button', { name: 'Synthetic guide.png', exact: true }).click()
  const preview = page.getByRole('img', { name: 'Synthetic guide.png' })
  await expect(preview).toBeVisible()
  await expect.poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1)
})

test('Settings sections, personal appearance and forms stay usable at responsive widths', async ({ page }) => {
  await mockApi(page)
  await mkdir(screenshotDirectory, { recursive: true })
  await signIn(page)
  expect(await page.evaluate(() => localStorage.getItem('cloudvault:theme:admin-1'))).toBeNull()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true')

  for (const width of [320, 360, 390, 414, 768, 1024, 1280, 1440, 1536, 1920]) {
    await page.setViewportSize({ width, height: 844 })
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value }, theme)
      await expect(page.locator('.settings-card-v2')).toBeVisible()
      const geometry = await page.evaluate(() => {
        const card = document.querySelector<HTMLElement>('.settings-card-v2')!
        const heading = document.querySelector<HTMLElement>('.page-heading h1')!
        const cardRect = card.getBoundingClientRect()
        const headingRect = heading.getBoundingClientRect()
        return {
          viewportWidth: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          cardLeft: cardRect.left,
          cardRight: cardRect.right,
          headingLeft: headingRect.left,
          headingRight: headingRect.right,
        }
      })
      expect(geometry.scrollWidth, `horizontal overflow at ${width}px, ${theme}: ${JSON.stringify(geometry)}`).toBeLessThanOrEqual(width)
      expect(geometry.cardLeft, `card clipped at ${width}px`).toBeGreaterThanOrEqual(0)
      expect(geometry.cardRight, `card clipped at ${width}px`).toBeLessThanOrEqual(width)
      expect(geometry.headingLeft).toBeGreaterThanOrEqual(0)
      expect(geometry.headingRight).toBeLessThanOrEqual(width)
    }
  }

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.getByRole('tab', { name: 'Appearance' }).click()
  await page.getByRole('radio', { name: /System/ }).click()
  expect(await page.evaluate(() => localStorage.getItem('cloudvault:theme:admin-1'))).toBe('system')
  await dismissToasts(page)
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await page.waitForTimeout(180)
  await page.screenshot({ path: path.join(screenshotDirectory, 'settings-appearance-desktop.png'), fullPage: true })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await page.waitForTimeout(180)
  await page.screenshot({ path: path.join(screenshotDirectory, 'settings-appearance-dark.png'), fullPage: true })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light' })
  await page.getByRole('tab', { name: 'Profile' }).click()
  await page.getByLabel('Full name').fill('Alex Example Updated')
  const profileRequest = page.waitForRequest((request) => request.url().endsWith('/api/v1/users/me') && request.method() === 'PATCH')
  await page.getByRole('button', { name: 'Save changes' }).click()
  expect((await profileRequest).postDataJSON()).toEqual({ name: 'Alex Example Updated' })

  await page.getByRole('tab', { name: 'Security' }).click()
  const securityFields = page.locator('.settings-password-control input')
  await securityFields.nth(0).fill('SyntheticCurrentPass123!')
  await securityFields.nth(1).fill('SyntheticNewPass123!')
  await securityFields.nth(2).fill('SyntheticNewPass123!')
  await expect(page.getByRole('button', { name: 'Update password' })).toBeEnabled()
  const passwordRequest = page.waitForRequest((request) => request.url().endsWith('/api/v1/auth/change-password') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Update password' }).click()
  expect((await passwordRequest).postDataJSON()).toEqual({ currentPassword: 'SyntheticCurrentPass123!', newPassword: 'SyntheticNewPass123!' })

  await page.getByRole('tab', { name: 'Workspace' }).click()
  await expect(page.getByLabel('Storage limit (GiB)')).toBeVisible()
  await page.getByLabel('Storage limit (GiB)').fill('2')
  const workspaceRequest = page.waitForRequest((request) => request.url().endsWith('/api/v1/settings') && request.method() === 'PUT')
  await page.getByRole('button', { name: 'Save workspace settings' }).click()
  expect((await workspaceRequest).postDataJSON()).toMatchObject({
    organizationName: 'Demo workspace', theme: 'DARK', storageLimitBytes: 2 * 1024 ** 3, notificationsEnabled: true,
  })

  await page.getByRole('tab', { name: 'Profile' }).click()
  await page.setViewportSize({ width: 1440, height: 700 })
  await page.locator('.sidebar-bottom button.nav-link').click()
  await expect(page.locator('.app-shell')).toHaveClass(/sidebar-collapsed/)
  await page.waitForTimeout(240)
  await dismissToasts(page)
  await page.screenshot({ path: path.join(screenshotDirectory, 'settings-collapsed-desktop.png'), fullPage: true })

  await page.setViewportSize({ width: 390, height: 740 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  await page.getByRole('button', { name: 'Close navigation' }).click()
  await expect(page.locator('.settings-card-v2')).toBeVisible()
  await dismissToasts(page)
  await page.waitForTimeout(240)
  await page.screenshot({ path: path.join(screenshotDirectory, 'settings-mobile.png'), fullPage: true })
})

test('header popovers are exclusive and confirmations keep icons and actions aligned', async ({ page }) => {
  await mockApi(page)
  await signIn(page)
  await page.getByRole('button', { name: 'Notifications' }).click()
  const notificationMenu = page.getByRole('region', { name: 'Notifications', exact: true })
  await expect(notificationMenu).toBeVisible()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await expect(notificationMenu).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Account menu', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Account menu', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeFocused()

  await page.getByRole('link', { name: 'All documents' }).click()
  const action = page.getByRole('button', { name: 'More actions for Synthetic guide.png' })
  await action.click()
  await page.getByRole('menuitem', { name: 'Move to trash' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Move to trash?' })
  await expect(dialog).toBeVisible()
  const layout = await dialog.evaluate((element) => {
    const icon = element.querySelector<HTMLElement>('.cv-confirmation-icon')!.getBoundingClientRect()
    const heading = element.querySelector<HTMLElement>('.cv-dialog__heading')!.getBoundingClientRect()
    const buttons = Array.from(element.querySelectorAll<HTMLButtonElement>('.cv-dialog__footer button'))
    return {
      iconRight: icon.right,
      headingLeft: heading.left,
      iconCenterY: icon.top + icon.height / 2,
      titleCenterY: element.querySelector<HTMLElement>('.cv-dialog__title')!.getBoundingClientRect().top + element.querySelector<HTMLElement>('.cv-dialog__title')!.getBoundingClientRect().height / 2,
      buttonWidths: buttons.map((button) => button.getBoundingClientRect().width),
      buttonIcons: buttons.map((button) => button.querySelectorAll('svg').length),
      dialogWidth: element.getBoundingClientRect().width,
    }
  })
  expect(layout.iconRight).toBeLessThan(layout.headingLeft)
  expect(Math.abs(layout.iconCenterY - layout.titleCenterY)).toBeLessThan(14)
  expect(layout.buttonIcons).toEqual([0, 0])
  expect(layout.buttonWidths[1]).toBeLessThan(layout.dialogWidth / 2)
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  const storageLink = page.getByRole('link', { name: 'Manage storage' })
  const storageGeometry = await storageLink.evaluate((element) => {
    const label = element.querySelector('span')!.getBoundingClientRect()
    const icon = element.querySelector('svg')!.getBoundingClientRect()
    return { labelRight: label.right, iconLeft: icon.left, labelCenterY: label.top + label.height / 2, iconCenterY: icon.top + icon.height / 2 }
  })
  expect(storageGeometry.labelRight).toBeLessThanOrEqual(storageGeometry.iconLeft)
  expect(Math.abs(storageGeometry.labelCenterY - storageGeometry.iconCenterY)).toBeLessThanOrEqual(2)
})

test('empty states use full-width page cards with distinct copy across themes and breakpoints', async ({ page }) => {
  await mockApi(page)
  await page.route('**/api/v1/documents*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    return fulfill(route, 200, { items: [], total: 0, page: 0, size: 10 })
  })
  await signIn(page)
  await expect(page.getByText('2.0 KB of 1.0 GB used', { exact: true })).toBeVisible()

  const widths = [390, 768, 1440]
  const themes = ['light', 'dark'] as const
  const emptyPages = [
    { link: 'Folders', title: 'No folders yet', description: 'Create a folder to organize your documents.' },
    { link: 'Favorites', title: 'No favorites yet', description: 'Star documents to find them quickly.' },
    { link: 'All documents', title: 'No documents yet', description: 'Upload your first document to get started.' },
    { link: 'Recent', title: 'No recent documents', description: 'Recently opened documents will appear here.' },
    { link: 'Archive', title: 'No archived documents', description: 'Archived documents will appear here.' },
    { link: 'Trash', title: 'Trash is empty', description: 'Deleted documents will appear here.' },
    { link: 'Notifications', title: 'No notifications', description: "You're all caught up." },
  ]

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 })
    for (const theme of themes) {
      await page.evaluate((selectedTheme) => { document.documentElement.dataset.theme = selectedTheme }, theme)
      for (const emptyPage of emptyPages) {
        if (width <= 760) await page.getByRole('button', { name: 'Open navigation' }).click()
        await page.getByRole('link', { name: emptyPage.link, exact: true }).click()
        await expect(page.getByRole('heading', { name: emptyPage.title, exact: true })).toBeVisible()
        await expect(page.getByText(emptyPage.description, { exact: true })).toBeVisible()

        const geometry = await page.locator('.empty-state-card').evaluate((card) => {
          const rect = card.getBoundingClientRect()
          return { width: rect.width, height: rect.height, parentWidth: card.parentElement!.getBoundingClientRect().width }
        })
        expect(geometry.height).toBeGreaterThanOrEqual(239)
        expect(geometry.width / geometry.parentWidth).toBeGreaterThan(0.95)
        await expect(page.locator('.pagination')).toHaveCount(0)

        const expectedBackground = theme === 'dark' ? 'rgb(17, 24, 39)' : 'rgb(255, 255, 255)'
        await expect.poll(() => page.locator('.empty-state-card').evaluate((card) => getComputedStyle(card).backgroundColor)).toBe(expectedBackground)
      }

      if (width <= 760) await page.getByRole('button', { name: 'Open navigation' }).click()
      await page.getByRole('link', { name: 'All documents', exact: true }).click()
      await page.getByRole('textbox', { name: 'Search documents' }).fill('unmatched search')
      await expect(page.getByRole('heading', { name: 'No results found', exact: true })).toBeVisible()
      await expect(page.getByText('Try a different search or adjust your filters.', { exact: true })).toBeVisible()
      await expect(page.locator('.pagination')).toHaveCount(0)
    }
  }
})
