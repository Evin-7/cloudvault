import { expect, test, type Page, type Route } from '@playwright/test'
import type { Dashboard } from '../src/api'

const longCategoryName = 'International-Merger-and-Acquisition-Confidentiality-Documentation'

function dashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    totalDocuments: 123456,
    activeDocuments: 123456,
    archivedDocuments: 0,
    storageUsedBytes: 8_192_000,
    storageLimitBytes: 1_073_741_824,
    totalUsers: 2,
    recentDocuments: [],
    monthlyUploads: [{ month: 'Dec', count: 123456 }],
    categoryCounts: [
      { name: 'Contracts', count: 41000 },
      { name: longCategoryName, count: 30800 },
      { name: 'Operations', count: 30700 },
      { name: 'Other', count: 20956 },
    ],
    fileTypeCounts: [],
    ...overrides,
  }
}

async function fulfill(route: Route, status: number, body: unknown) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
}

async function mockApi(page: Page, initialDashboard = dashboard()) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const endpoint = url.pathname.replace('/api/v1', '')
    if (endpoint === '/auth/refresh') return fulfill(route, 401, { message: 'No active session' })
    if (endpoint === '/auth/login') return fulfill(route, 200, {
      accessToken: 'synthetic-test-token', expiresIn: 900,
      user: { id: 'admin-1', name: 'Alex Example', email: 'alex@example.test', role: 'ADMIN', organizationName: 'Demo workspace' },
    })
    if (endpoint === '/workspace/summary') return fulfill(route, 200, { storageUsedBytes: 8_192_000, storageLimitBytes: 1_073_741_824, trashCount: 0, theme: 'LIGHT' })
    if (endpoint === '/dashboard') return fulfill(route, 200, initialDashboard)
    if (endpoint === '/audit') return fulfill(route, 200, { items: [], total: 0, page: 0, size: 5 })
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
  await expect(page.getByRole('heading', { name: 'By category' })).toBeVisible()
  const welcome = page.locator('[data-sonner-toast]').filter({ hasText: 'Welcome back' })
  if (await welcome.count()) await welcome.locator('[data-close-button]').click()
  await page.mouse.move(0, 0)
}

async function expectRingInsideSvg(page: Page) {
  await expect.poll(() => page.locator('.donut-wrap').evaluate((wrap) => {
    const svg = wrap.querySelector('svg')
    if (!svg || !svg.querySelector('.recharts-pie-sector path')) return -1
    const svgBounds = svg.getBoundingClientRect()
    const wrapBounds = wrap.getBoundingClientRect()
    return Math.abs(svgBounds.x + svgBounds.width / 2 - (wrapBounds.x + wrapBounds.width / 2))
  }), { timeout: 10_000 }).toBeLessThan(1)
  const geometry = await page.locator('.donut-wrap').evaluate((wrap) => {
    const svg = wrap.querySelector('svg')!
    const viewBox = svg.viewBox.baseVal
    const svgBounds = { x: viewBox.x, y: viewBox.y, width: viewBox.width, height: viewBox.height }
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>('.recharts-pie-sector path'))
    return {
      svgBounds,
      wrapBounds: (() => { const rect = wrap.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height } })(),
      svgScreenBounds: (() => { const rect = svg.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height } })(),
      paths: paths.map((path) => {
        const rect = path.getBBox()
        return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
      }),
      ringCenter: (() => {
        const boxes = paths.map((path) => path.getBBox())
        const minX = Math.min(...boxes.map((box) => box.x))
        const maxX = Math.max(...boxes.map((box) => box.x + box.width))
        const minY = Math.min(...boxes.map((box) => box.y))
        const maxY = Math.max(...boxes.map((box) => box.y + box.height))
        return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
      })(),
      labelBounds: (() => { const rect = wrap.querySelector('.donut-label')!.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height } })(),
    }
  })
  expect(geometry.paths.length).toBeGreaterThan(0)
  for (const bounds of geometry.paths) {
    expect(bounds.x, 'ring path clips left inside SVG').toBeGreaterThanOrEqual(geometry.svgBounds.x - 1)
    expect(bounds.y, 'ring path clips top inside SVG').toBeGreaterThanOrEqual(geometry.svgBounds.y - 1)
    expect(bounds.x + bounds.width, 'ring path clips right inside SVG').toBeLessThanOrEqual(geometry.svgBounds.x + geometry.svgBounds.width + 1)
    expect(bounds.y + bounds.height, 'ring path clips bottom inside SVG').toBeLessThanOrEqual(geometry.svgBounds.y + geometry.svgBounds.height + 1)
  }
  expect(Math.abs(geometry.labelBounds.x + geometry.labelBounds.width / 2 - (geometry.wrapBounds.x + geometry.wrapBounds.width / 2))).toBeLessThan(1)
  expect(Math.abs(geometry.labelBounds.y + geometry.labelBounds.height / 2 - (geometry.wrapBounds.y + geometry.wrapBounds.height / 2))).toBeLessThan(1)
  expect(Math.abs(geometry.svgScreenBounds.x + geometry.svgScreenBounds.width / 2 - (geometry.wrapBounds.x + geometry.wrapBounds.width / 2))).toBeLessThan(1)
  expect(Math.abs(geometry.svgScreenBounds.y + geometry.svgScreenBounds.height / 2 - (geometry.wrapBounds.y + geometry.wrapBounds.height / 2))).toBeLessThan(1)
  expect(Math.abs(geometry.ringCenter.x - geometry.svgBounds.width / 2)).toBeLessThan(1)
  expect(Math.abs(geometry.ringCenter.y - geometry.svgBounds.height / 2)).toBeLessThan(1)
  return geometry
}

test('dashboard charts fit the SVG and keep their labels readable across viewport widths', async ({ page }) => {
  await mockApi(page)
  await signIn(page)

  for (const width of [360, 390, 768, 1024, 1280, 1440, 1536]) {
    await page.setViewportSize({ width, height: 1000 })
    const geometry = await expectRingInsideSvg(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `horizontal overflow at ${width}px`).toBeLessThanOrEqual(width)
    expect(geometry.paths.length, `expected category paths at ${width}px`).toBe(4)
    await expect(page.locator('.donut-label strong')).toHaveText('123,456')
    await expect(page.locator('.donut-label span')).toHaveText('files')

    const legend = page.locator('.legend-list')
    const longName = legend.getByText(longCategoryName, { exact: true })
    await expect(longName).toBeVisible()
    const legendLayout = await longName.evaluate((element) => {
      const style = getComputedStyle(element)
      const rect = element.getBoundingClientRect()
      const panel = element.closest('.breakdown-panel')!.getBoundingClientRect()
      return { overflowWrap: style.overflowWrap, whiteSpace: style.whiteSpace, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, withinPanel: rect.left >= panel.left && rect.right <= panel.right }
    })
    expect(legendLayout).toMatchObject({ overflowWrap: 'anywhere', whiteSpace: 'normal', withinPanel: true })
    expect(legendLayout.scrollWidth).toBeLessThanOrEqual(legendLayout.clientWidth + 1)

    const activityHeader = await page.locator('.chart-panel-heading').evaluate((element) => {
      const subtitle = element.querySelector('p')!
      const select = element.querySelector('.chart-range-select')!
      const selectStyle = getComputedStyle(select)
      return { selectWidth: select.getBoundingClientRect().width, flex: selectStyle.flex, subtitleWhiteSpace: getComputedStyle(subtitle).whiteSpace, subtitleOverflow: subtitle.scrollWidth > subtitle.clientWidth + 1 }
    })
    expect(activityHeader.selectWidth).toBeGreaterThanOrEqual(150)
    expect(activityHeader.selectWidth).toBeLessThanOrEqual(170)
    expect(activityHeader.subtitleWhiteSpace).toBe('nowrap')
    expect(activityHeader.subtitleOverflow).toBe(false)

    if (width === 390) await page.setViewportSize({ width, height: 1500 })
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `test-results/dashboard-charts-${width}.png`, fullPage: true })
    }
  }
})

test('donut renders a neutral empty ring with a zero count and plural label', async ({ page }) => {
  await mockApi(page, dashboard({ totalDocuments: 0, activeDocuments: 0, categoryCounts: [] }))
  await signIn(page)
  await expectRingInsideSvg(page)
  await expect(page.locator('.donut-label strong')).toHaveText('0')
  await expect(page.locator('.donut-label span')).toHaveText('files')
  await expect(page.getByText('No documents yet', { exact: true })).toBeVisible()
  await expect(page.locator('.donut-wrap .recharts-pie-sector path')).toHaveCount(1)
  await expect(page.locator('.donut-wrap .recharts-pie-sector path')).toHaveAttribute('fill', 'var(--line-strong)')

})

test('donut renders one category as a complete ring with the singular file label', async ({ page }) => {
  await mockApi(page, dashboard({ totalDocuments: 1, activeDocuments: 1, categoryCounts: [{ name: 'Contracts', count: 1 }, { name: 'Unused category', count: 0 }] }))
  await signIn(page)
  await expectRingInsideSvg(page)
  await expect(page.locator('.donut-label strong')).toHaveText('1')
  await expect(page.locator('.donut-label span')).toHaveText('file')
  await expect(page.locator('.legend-list a')).toHaveCount(2)
  await expect(page.locator('.donut-wrap .recharts-pie-sector path')).toHaveCount(1)
  const fullRing = await page.locator('.donut-wrap .recharts-pie-sector path').evaluate((path) => {
    const bounds = (path as SVGGraphicsElement).getBBox()
    const centerX = bounds.x + bounds.width / 2
    const centerY = bounds.y + bounds.height / 2
    const sampleRadius = bounds.width * 0.455
    const svgPath = path as SVGGeometryElement
    return Array.from({ length: 12 }, (_, index) => {
      const angle = .13 + index * Math.PI / 6
      return svgPath.isPointInFill(new DOMPoint(centerX + Math.cos(angle) * sampleRadius, centerY + Math.sin(angle) * sampleRadius))
    })
  })
  expect(fullRing, 'single category should fill all directions without a segment gap').toEqual(Array(12).fill(true))
})
