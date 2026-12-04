import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const email = process.env.CLOUDVAULT_TEST_EMAIL || 'admin@cloudvault.local'
const password = process.env.CLOUDVAULT_TEST_PASSWORD
const viewportWidths = [390, 768, 1024, 1440, 1536]

async function signIn(page: Page) {
  if (!password) throw new Error('Set CLOUDVAULT_TEST_PASSWORD to the local demo password before running Playwright.')

  await page.goto('/login')
  const loginResponse = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/login') && response.request().method() === 'POST')
  await page.getByLabel('Work email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  const response = await loginResponse
  expect(response.ok(), `local login returned HTTP ${response.status()}`).toBeTruthy()
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
}

async function setSidebarCollapsed(page: Page, collapsed: boolean) {
  const shell = page.locator('.app-shell')
  const isCollapsed = await shell.evaluate((element) => element.classList.contains('sidebar-collapsed'))
  if (isCollapsed !== collapsed) {
    await page.locator('.sidebar-bottom button.nav-link').click()
    await page.waitForTimeout(260)
  }
}

async function assertRetentionLayout(page: Page, expectedColumns?: number) {
  const layout = await page.evaluate(() => {
    const grid = document.querySelector<HTMLElement>('.retention-grid')
    const cards = Array.from(document.querySelectorAll<HTMLElement>('.retention-card'))
    const rect = (element: Element) => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect()
      return { left, top, right, bottom, width, height }
    }
    const required = <T extends Element>(card: Element, selector: string) => {
      const element = card.querySelector<T>(selector)
      if (!element) throw new Error(`Retention card is missing ${selector}`)
      return element
    }

    return {
      pageWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      contentWidth: document.querySelector<HTMLElement>('.retention-page')?.clientWidth ?? 0,
      contentScrollWidth: document.querySelector<HTMLElement>('.retention-page')?.scrollWidth ?? 0,
      gridColumns: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : 0,
      cards: cards.map((card) => {
        const field = required<HTMLElement>(card, '.retention-field')
        const input = required<HTMLInputElement>(card, '.retention-days-input')
        const suffix = required<HTMLElement>(card, '.retention-input-row > :last-child')
        const checkbox = required<HTMLInputElement>(card, '.switch-label input')
        const checkboxText = required<HTMLElement>(card, '.switch-label span')
        const footer = required<HTMLElement>(card, '.retention-card-footer')
        const button = required<HTMLButtonElement>(card, '.retention-save-button')
        const icon = required<HTMLElement>(card, '.retention-icon')
        const title = required<HTMLElement>(card, '.retention-title h2')
        return {
          card: rect(card),
          display: getComputedStyle(card).display,
          direction: getComputedStyle(card).flexDirection,
          field: rect(field),
          input: rect(input),
          suffix: rect(suffix),
          checkbox: rect(checkbox),
          checkboxText: rect(checkboxText),
          checkboxTextFits: checkboxText.scrollWidth <= checkboxText.clientWidth && checkboxText.scrollHeight <= checkboxText.clientHeight + 1,
          footer: rect(footer),
          button: rect(button),
          icon: rect(icon),
          title: rect(title),
          buttonWidthStyle: getComputedStyle(button).width,
        }
      }),
    }
  })

  expect(layout.contentScrollWidth, `retention content overflows at ${layout.pageWidth}px`).toBeLessThanOrEqual(layout.contentWidth)
  expect(layout.documentWidth, `page overflows the viewport at ${layout.pageWidth}px`).toBeLessThanOrEqual(layout.pageWidth)
  expect(layout.cards, 'all five retention cards should render').toHaveLength(5)
  if (expectedColumns) expect(layout.gridColumns).toBe(expectedColumns)

  for (const card of layout.cards) {
    expect(card.display).toBe('flex')
    expect(card.direction).toBe('column')
    expect(card.checkboxTextFits, 'the complete checkbox label must remain visible').toBeTruthy()
    expect(card.checkboxText.left).toBeGreaterThanOrEqual(card.card.left)
    expect(card.checkboxText.right).toBeLessThanOrEqual(card.card.right)
    expect(card.footer.top).toBeGreaterThanOrEqual(card.checkboxText.bottom)
    expect(card.button.right).toBeLessThanOrEqual(card.card.right)
    expect(card.button.right).toBeGreaterThanOrEqual(card.card.right - 30)
    expect(card.button.width).toBeLessThan(card.card.width * 0.6)
    expect(card.input.width).toBeGreaterThan(card.field.width * 0.6)
    expect(card.suffix.left - card.input.right).toBeLessThanOrEqual(12)
    expect(Math.abs((card.icon.top + card.icon.height / 2) - (card.title.top + card.title.height / 2))).toBeLessThanOrEqual(6)
    expect(Math.abs(card.field.left - card.checkbox.left)).toBeLessThanOrEqual(1)
  }

  return layout
}

test('retention cards stay readable at responsive widths and save valid policy changes', async ({ page }) => {
  await signIn(page)
  await page.goto('/retention')
  await expect(page.getByRole('heading', { name: 'Retention policies' })).toBeVisible()
  await expect(page.locator('.retention-card')).toHaveCount(5)
  await expect(page.getByText('Category-based lifecycle')).toHaveCount(0)

  const screenshotDirectory = path.resolve(process.cwd(), 'test-results')
  await mkdir(screenshotDirectory, { recursive: true })

  for (const width of viewportWidths) {
    await page.setViewportSize({ width, height: 1800 })
    await page.waitForTimeout(280)
    const expandedColumns = width <= 768 ? 1 : 2
    const expanded = await assertRetentionLayout(page, expandedColumns)
    await page.screenshot({ path: path.join(screenshotDirectory, `retention-expanded-${width}.png`), fullPage: true })

    if (width >= 768) {
      await setSidebarCollapsed(page, true)
      await assertRetentionLayout(page, 2)
      await page.screenshot({ path: path.join(screenshotDirectory, `retention-collapsed-${width}.png`), fullPage: true })
      await setSidebarCollapsed(page, false)
    }

    if (width === 1440) {
      const finance = page.locator('.retention-card').first()
      const daysInput = finance.locator('input[name="days"]')
      const enabledInput = finance.locator('input[name="enabled"]')
      const currentDays = await daysInput.inputValue()
      const currentlyEnabled = await enabledInput.isChecked()
      const updatedDays = String(Number(currentDays) + 1)
      await daysInput.fill(updatedDays)
      await expect(finance.getByRole('button', { name: 'Save policy' })).toBeEnabled()
      const savedResponse = page.waitForResponse((response) => response.url().includes('/api/v1/retention/Finance') && response.request().method() === 'PUT')
      await finance.getByRole('button', { name: 'Save policy' }).click()
      expect((await savedResponse).ok()).toBeTruthy()
      expect(await daysInput.inputValue()).toBe(updatedDays)
      expect(await enabledInput.isChecked()).toBe(currentlyEnabled)
      await expect(page.getByText('Retention policy saved')).toBeVisible()
    }

    expect(expanded.cards).toHaveLength(5)
  }
})
