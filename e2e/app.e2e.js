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
    // The top bar has no page links: the one Main navigation is the tab bar. The full logo heads it (CIQ-308).
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(1)
    await expect(page.getByTestId('app-logo')).toBeVisible()
    await expect(page.getByTestId('app-logo')).toHaveAccessibleName('CadenceIQ, go to your Overview')
    expect((await page.getByTestId('app-logo').boundingBox()).width, 'the full logo, not the mark').toBeGreaterThan(80)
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
      const logo = await page.getByTestId('app-logo').boundingBox()
      expect(logo.y, 'logo below the status bar').toBeGreaterThanOrEqual(47)
    }
    // A full-screen overlay stops short of both: the coach panel.
    await page.goto('/athlete')
    await page.getByRole('button', { name: /Ask the coach/ }).first().click()
    const panel = await page.getByRole('dialog').first().boundingBox()
    expect(panel.y).toBeGreaterThanOrEqual(47)
    expect(panel.y + panel.height).toBeLessThanOrEqual(page.viewportSize().height - 34 + 0.5)
  })

  // CIQ-309: pinching, double-tapping or tapping into a field must not zoom the app.
  test('the app does not zoom', async ({ page }) => {
    await page.goto('/athlete')
    await expect(page.getByTestId('week-overview')).toBeVisible()
    const viewport = await page.locator('meta[name=viewport]').getAttribute('content')
    expect(viewport).toContain('maximum-scale=1')
    expect(viewport).toContain('user-scalable=no')
    await expect(page.locator('html')).toHaveCSS('touch-action', 'manipulation')
  })

  test('Feedback is in the avatar menu', async ({ page }) => {
    await page.goto('/athlete')
    await expect(page.getByTestId('week-overview')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Feedback', exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: 'Your menu' }).click()
    await page.getByRole('button', { name: 'Send feedback' }).click()
    await expect(page.getByRole('textbox', { name: 'Your feedback' })).toBeVisible()
  })

  // CIQ-308: the stage is the hero; today is one line; the week's purpose folds into Week details.
  test('Overview: today as one line, the stage, then fitness and body side by side', async ({ page }) => {
    // A planned ride today, so the week has a purpose to fold into Week details.
    const d = new Date()
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'w1', date, kind: 'bike', name: 'Steady 75', plan_id: null, key_session: false,
        structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 75, ftpPct: 75 }], totalMin: 75, tss: 74 } }] })
      : route.fallback())
    await page.goto('/athlete')
    const today = page.getByTestId('today-section')
    await expect(today).toBeVisible()
    // The today bar stays in its section: the tab bar is at the bottom.
    await expect(page.getByTestId('today-bar')).not.toHaveCSS('position', 'fixed')
    const top = async id => (await page.getByTestId(id).boundingBox()).y
    const order = [await top('today-section'), await top('stage-week'), await top('overview-pair')]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const fitness = await page.getByTestId('card-fitness').boundingBox()
    const body = await page.getByTestId('card-body').boundingBox()
    expect(Math.abs(fitness.y - body.y)).toBeLessThan(2)
    // No list under the stage: each column has its day and time.
    await expect(page.getByTestId('stage-list')).toHaveCount(0)
    await expect(page.getByTestId('stage-chips')).toBeVisible()
    // How are you today? waits behind How are you?
    await expect(page.getByText('How are you today?')).toBeHidden()
    await page.getByTestId('how-are-you').click()
    await expect(page.getByText('How are you today?')).toBeVisible()
    await expect(page.getByTestId('how-are-you')).toHaveCount(0)
    // The week's purpose opens from Week details.
    const week = page.getByTestId('week-details')
    await expect(week.getByTestId('card-week')).toBeHidden()
    await week.getByText('Week details').click()
    await expect(week.getByTestId('card-week')).toBeVisible()
    // Coach stays in the Athlete header; Calendar and Analytics stay its tabs.
    await expect(page.getByRole('button', { name: 'Ask the coach' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Calendar' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Analytics' })).toBeVisible()
  })

  test('Calendar: the season is one line that opens the Season sheet', async ({ page }) => {
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Calendar' }).click()
    await expect(page.getByTestId('month-bar')).toBeVisible()
    await expect(page.getByTestId('month-bar').getByRole('button', { name: 'Upload .fit files' })).toBeVisible()
    await expect(page.getByTestId('calendar-today')).toHaveCount(0)
    await expect(page.getByTestId('week-line').first()).toBeVisible()
    await page.getByTestId('season-line').click()
    const sheet = page.getByTestId('season-sheet')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByText('Training plan', { exact: true })).toBeVisible()
    await expect(sheet.getByRole('button', { name: /Season and races|Set up your season/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
  })

  test('Social: pages are tabs and posting is in the + menu', async ({ page }) => {
    await page.goto('/social')
    const tabs = page.getByRole('tablist', { name: 'Social' })
    for (const t of ['Feed', 'Groups', 'Friends', 'Scoreboard', 'Profile']) await expect(tabs.getByRole('tab', { name: new RegExp(`^${t}`) })).toBeVisible()
    await expect(page.getByTestId('social-chips')).toBeVisible()
    await expect(page.getByTestId('social-hint')).toHaveCount(0)
    // No row of post buttons on the feed: they're in Create.
    await expect(page.getByRole('region', { name: 'Post to the feed' })).toHaveCount(0)
    await page.getByTestId('social-create').click()
    const sheet = page.getByTestId('social-create-sheet')
    await expect(sheet.getByText('Profile › Ride sharing')).toBeVisible()
    await sheet.getByRole('button', { name: 'Post an event' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'New event' })).toBeVisible()
    // Ride sharing lives in Profile.
    await tabs.getByRole('tab', { name: /^Profile/ }).click()
    await page.getByTestId('ride-sharing-row').click()
    await expect(page.getByRole('heading', { name: 'Ride sharing' })).toBeVisible()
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
    // The website still zooms (CIQ-309).
    expect(await page.locator('meta[name=viewport]').getAttribute('content')).toBe('width=device-width, initial-scale=1.0')
    await expect(page.locator('html')).not.toHaveCSS('touch-action', 'manipulation')
    // CIQ-308's app changes stay out of the website.
    await expect(page.getByTestId('app-logo')).toHaveCount(0)
    await expect(page.getByTestId('how-are-you')).toHaveCount(0)
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await expect(page.getByTestId('season-line')).toHaveCount(0)
    await page.goto('/social')
    await expect(page.getByRole('region', { name: 'Post to the feed' })).toBeVisible()
    await expect(page.getByTestId('social-create')).toHaveCount(0)
  })
})
