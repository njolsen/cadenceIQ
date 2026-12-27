// CIQ-306: the iPhone app's layout (APP_LAYOUT): the pages as tabs at the bottom, a slim top bar,
// Feedback in the avatar menu and a tighter Overview. The app's own shell can't run here, so the
// development preview switch (localStorage ciq_app_layout) turns the layout on at phone size;
// the website's layout is checked to be unchanged without it.
import { test as base, expect } from '@playwright/test'
import { ME, SUPABASE, mockApi, mockSupabase, mockTiles, sessionScript } from './mock.js'

const test = base.extend({
  appLayout: [true, { option: true }],
  page: async ({ page, appLayout }, use) => {
    const errors = []
    page.on('pageerror', e => errors.push(`page error: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`)
    })
    await page.route(`${SUPABASE}/**`, mockSupabase)
    await page.route('https://tiles.openfreemap.org/**', mockTiles)
    await page.route('**/api/**', mockApi)
    await page.addInitScript(sessionScript, ME)
    if (appLayout) await page.addInitScript(() => window.localStorage.setItem('ciq_app_layout', '1'))
    await use(page)
    expect(errors, 'errors on the page').toEqual([])
  },
})

test.describe('the iPhone app', () => {
  test.skip(({ isMobile }) => !isMobile, 'the app runs at phone size')

  test('bottom tabs move between the pages', async ({ page }) => {
    await page.goto('/athlete')
    const tabs = page.getByTestId('bottom-tabs')
    await expect(tabs).toBeVisible()
    await expect(page.getByTestId('app-title')).toHaveText('Athlete')
    // The top bar has no page links: the one Main navigation is the tab bar.
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'CadenceIQ, go to your Overview' })).toHaveCount(0)
    await expect(tabs.getByRole('link', { name: 'Athlete' })).toHaveAttribute('aria-current', 'page')

    await tabs.getByRole('link', { name: /^Social/ }).click()
    await expect(page).toHaveURL(/\/social/)
    await expect(page.getByTestId('app-title')).toHaveText('Social')

    await tabs.getByRole('link', { name: 'Garage' }).click()
    await expect(page).toHaveURL(/\/equipment/)
    await expect(page.getByTestId('app-title')).toHaveText('My Garage')
    await expect(tabs.getByRole('link', { name: 'Garage' })).toHaveAttribute('aria-current', 'page')
  })

  // CIQ-307: on a real iPhone the status bar and home indicator take space at the top and bottom.
  // Their sizes are set by hand here (a browser has none) and everything must stay on screen.
  test('the tab bar and top bar stay clear of the status bar and home indicator', async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        document.documentElement.style.setProperty('--safe-top', '47px')
        document.documentElement.style.setProperty('--safe-bottom', '34px')
      })
    })
    for (const path of ['/athlete', '/social', '/equipment']) {
      await page.goto(path)
      await expect(page.locator('html')).toHaveClass(/ciq-app/)
      const viewport = page.viewportSize()
      const tabs = await page.getByTestId('bottom-tabs').boundingBox()
      expect(tabs.y + tabs.height, `tab bar on screen at ${path}`).toBeLessThanOrEqual(viewport.height + 0.5)
      expect(tabs.height, 'room for the home indicator').toBeGreaterThanOrEqual(34 + 48)
      const title = await page.getByTestId('app-title').boundingBox()
      expect(title.y, 'title below the status bar').toBeGreaterThanOrEqual(47)
    }
    // A full-screen overlay stops short of both: the coach panel.
    await page.goto('/athlete')
    await page.getByRole('button', { name: /Ask the coach/ }).first().click()
    const panel = await page.getByRole('dialog').first().boundingBox()
    expect(panel.y).toBeGreaterThanOrEqual(47)
    expect(panel.y + panel.height).toBeLessThanOrEqual(page.viewportSize().height - 34 + 0.5)
  })

  test('Feedback is in the avatar menu', async ({ page }) => {
    await page.goto('/athlete')
    await expect(page.getByTestId('week-overview')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Feedback', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Your menu' }).click()
    await page.getByRole('button', { name: 'Send feedback' }).click()
    await expect(page.getByRole('textbox', { name: 'Your feedback' })).toBeVisible()
  })

  test('Overview: today first, the week, then fitness and body side by side', async ({ page }) => {
    await page.goto('/athlete')
    const today = page.getByTestId('today-section')
    await expect(today).toBeVisible()
    // The today bar stays in its section: the tab bar is at the bottom.
    await expect(page.getByTestId('today-bar')).not.toHaveCSS('position', 'fixed')
    const top = async id => (await page.getByTestId(id).boundingBox()).y
    const order = [await top('today-section'), await top('card-week'), await top('stage-week'), await top('overview-pair')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const fitness = await page.getByTestId('card-fitness').boundingBox()
    const body = await page.getByTestId('card-body').boundingBox()
    expect(Math.abs(fitness.y - body.y)).toBeLessThan(2)
    // The day-by-day list folds behind a tap.
    const days = page.getByTestId('stage-days')
    await expect(days.getByTestId('stage-list')).toBeHidden()
    await days.getByText('Day by day').click()
    await expect(days.getByTestId('stage-list')).toBeVisible()
    // Coach stays in the Athlete header; Calendar and Analytics stay its tabs.
    await expect(page.getByRole('button', { name: 'Ask the coach' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Calendar' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Analytics' })).toBeVisible()
  })
})

test.describe('the website', () => {
  test.use({ appLayout: false })

  test('keeps the top nav and the Feedback pill', async ({ page }) => {
    await page.goto('/athlete')
    await expect(page.getByTestId('week-overview')).toBeVisible()
    await expect(page.getByTestId('bottom-tabs')).toHaveCount(0)
    await expect(page.locator('html')).not.toHaveClass(/ciq-app/)
    await expect(page.getByRole('link', { name: 'CadenceIQ, go to your Overview' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Feedback', exact: true })).toBeVisible()
  })
})
