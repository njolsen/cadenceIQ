import { Buffer } from 'node:buffer'
// CIQ-133: does every main screen open without an error? Runs at desktop and phone size
// (playwright.config.js). A page error, or a console error other than a failed request
// (the mock answers 503 for API calls it doesn't cover), fails the test.
import { gzipSync } from 'node:zlib'
import { strToU8, zipSync } from 'fflate'
import { test as base, expect } from '@playwright/test'
import { routeFromPoints } from '../src/lib/groupRoute.js'
import { ME, SUPABASE, grantRoute, mockApi, mockRides, mockSupabase, mockTiles, sessionScript } from './mock.js'

const test = base.extend({
  signedIn: [true, { option: true }],
  page: async ({ page, signedIn }, use) => {
    const errors = []
    page.on('pageerror', e => errors.push(`page error: ${e.message}`))
    page.on('console', m => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`)
    })
    await page.route(`${SUPABASE}/**`, mockSupabase)
    await page.route('https://tiles.openfreemap.org/**', mockTiles)
    await page.route('**/api/**', mockApi)
    if (signedIn) await page.addInitScript(sessionScript, ME)
    await use(page)
    expect(errors, 'errors on the page').toEqual([])
  },
})

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// Today's planned ride (an hour, easy), so the Overview's today bar offers Ride it (CIQ-234):
// the ride tests start there.
const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const planToday = page => page.route(`${SUPABASE}/rest/v1/workouts**`, route => (route.request().method() === 'GET'
  ? route.fulfill({ json: [{ id: 'today1', date: localToday(), kind: 'bike', name: 'Endurance hour', plan_id: null, key_session: false,
    structure: { blocks: [{ id: 1, type: 'warmup', durationMin: 10, ftpPct: 55 }, { id: 2, type: 'recovery', durationMin: 40, ftpPct: 68 }, { id: 3, type: 'cooldown', durationMin: 10, ftpPct: 50 }], totalMin: 60, tss: 45 } }] })
  : route.fallback()))

// The events a rider has: their own list (my_events()) and the table the scoreboard reads.
async function serveEvents(page, rows) {
  await page.route(`${SUPABASE}/rest/v1/rpc/my_events**`, route => route.fulfill({ json: rows }))
  await page.route(`${SUPABASE}/rest/v1/group_events**`, route => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
}

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('landing page', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Your cycling, all in one place')
    await expect(page.getByRole('link', { name: 'Sign in' }).first()).toBeVisible()
    // The pictures are screenshots of the app (scripts/landing_shots.mjs), and they load.
    for (const name of ['today', 'week', 'garage', 'season']) {
      const img = page.locator(`img[src^="/landing/${name}"]`)
      await img.scrollIntoViewIfNeeded()
      await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true)
    }
    // CIQ-300: Connects to is a grid of tiles, one per source, with its status.
    await expect(page.getByRole('heading', { name: 'Connects to what you already use' })).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Garmin Connect' }).filter({ hasText: 'Available' }).first()).toBeVisible()
    // CIQ-261: no prices or plans until the owner is ready to sell.
    await expect(page.getByRole('region', { name: 'Plans' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Plans' })).toHaveCount(0)
    await expect(page.getByText('$12')).toHaveCount(0)
    // CIQ-255: a support contact in the footer.
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Help' })).toHaveAttribute('href', 'mailto:hello@cadenceiqcycling.com')
  })

  test('sign-in screen', async ({ page }) => {
    await page.goto('/athlete')
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible()
    await expect(page.getByLabel('Password')).toBeVisible()
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect(page.getByText('Reset your password')).toBeVisible()
    await page.getByRole('button', { name: 'Back to sign in' }).click()
    await page.getByRole('button', { name: 'Email me a link instead' }).click()
    await expect(page.getByRole('button', { name: 'Send link' })).toBeVisible()
  })

  // CIQ-286: signed in by an emailed link with no password yet, the app asks for one first.
  test('choose a password before the app', async ({ page }) => {
    await page.route(`${SUPABASE}/auth/v1/user**`, route => route.fulfill({ json: { id: ME, email: 'rider@test.invalid', aud: 'authenticated', role: 'authenticated' } }))
    await page.addInitScript(sessionScript, ME)
    await page.addInitScript(() => {
      const s = JSON.parse(localStorage.getItem('sb-fake-auth-token'))
      delete s.user.user_metadata
      localStorage.setItem('sb-fake-auth-token', JSON.stringify(s))
    })
    await page.goto('/athlete')
    await expect(page.getByText('Choose your password')).toBeVisible()
    await page.getByLabel('New password').fill('long enough one')
    await page.getByLabel('Type it again').fill('something else')
    await page.getByRole('button', { name: 'Save password' }).click()
    await expect(page.getByRole('alert')).toContainText("don't match")
  })

  test('privacy policy', async ({ page }) => {
    await page.goto('/privacy')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Privacy')
    await expect(page.getByRole('link', { name: 'hello@cadenceiqcycling.com' })).toBeVisible() // CIQ-255
  })

  // CIQ-254: the parts email's one-click link works signed out, asks first, and says when a link is spent.
  test('unsubscribe from the parts email', async ({ page }) => {
    const posted = []
    await page.route('**/api/email/unsubscribe', route => {
      const t = route.request().postDataJSON()?.t
      posted.push(t)
      return route.fulfill({ json: { off: t === 'good.tok-en.x_1' } })
    })
    await page.goto('/unsubscribe#good.tok-en.x_1')
    await expect(page.getByRole('heading', { name: 'Stop the weekly parts email?' })).toBeVisible()
    expect(posted).toEqual([]) // opening the link changes nothing
    await expect(page).toHaveURL(/\/unsubscribe$/) // the token is out of the address
    await page.getByRole('button', { name: 'Turn it off' }).click()
    await expect(page.getByRole('heading', { name: 'The weekly parts email is off' })).toBeVisible()
    expect(posted).toEqual(['good.tok-en.x_1'])

    // A link from an email always loads the page afresh (a # change alone wouldn't).
    await page.goto('about:blank')
    await page.goto('/unsubscribe#used.tok-en.x_1')
    await page.getByRole('button', { name: 'Turn it off' }).click()
    await expect(page.getByRole('heading', { name: 'This link doesn’t work any more' })).toBeVisible()
    await page.goto('about:blank')
    await page.goto('/unsubscribe')
    await expect(page.getByRole('heading', { name: 'This link doesn’t work any more' })).toBeVisible()
  })
})

test.describe('signed in', () => {
  test('Overview', async ({ page }) => {
    await page.goto('/athlete')
    // CIQ-234: the week at a glance first, with no readiness score on the page
    const glance = page.getByTestId('week-overview')
    await expect(glance.getByRole('heading', { name: 'This week', exact: true })).toBeVisible()
    for (const q of ['Fitness', "This week's purpose", 'Body status']) {
      await expect(glance.getByRole('heading', { name: q, exact: true })).toBeVisible()
    }
    await expect(page.getByTestId('card-fitness')).toContainText('Rising')
    await expect(page.getByTestId('card-week')).toContainText('No plan yet')
    await expect(page.getByTestId('card-week').getByRole('button', { name: 'Build my plan' })).toBeVisible()
    await expect(page.getByTestId('card-week').getByRole('button', { name: 'Upload my plan' })).toBeVisible()
    await expect(page.getByTestId('card-body')).toContainText('No wearable yet')
    await expect(page.getByTestId('card-body').getByRole('button', { name: 'Tell us how you feel' })).toBeVisible()
    await expect(page.getByTestId('stage-week')).toContainText("This week's stage")
    await expect(page.getByTestId('stage-week')).toContainText('Build or upload a plan to see the week ahead')
    await expect(page.getByTestId('stage-week').getByRole('img', { name: 'No recovery yet' }).first()).toBeAttached()
    await expect(page.getByTestId('today-bar')).toContainText('No ride planned')
    await expect(page.getByLabel("How today's readiness is built")).toHaveCount(0)
    await expect(page.getByText(/Readiness \d/)).toHaveCount(0)
    // Details starts closed and opens on a tap
    const fitness = page.getByTestId('card-fitness')
    await expect(fitness.getByText(/average daily training load/)).toBeHidden()
    await fitness.getByText('Details').click()
    await expect(fitness.getByText(/average daily training load/)).toBeVisible()
    // The old day view is gone (no timeline, no three choices, no other days); how the rider is
    // today stays, and still saves.
    await expect(page.getByRole('list', { name: 'How the day stands' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Previous day' })).toHaveCount(0)
    // How are you today? is part of the navy Today section, under the today bar (desktop).
    const checkIn = page.getByTestId('today-section').getByRole('region', { name: 'How you are today' })
    // Folded until tapped, saying what's reported.
    await expect(checkIn.getByRole('group', { name: 'Stress' })).toBeHidden()
    await checkIn.getByText('How are you today?').click()
    await checkIn.getByRole('group', { name: 'Stress' }).getByRole('button', { name: 'Mild' }).click()
    await expect(checkIn.getByRole('group', { name: 'Stress' }).getByRole('button', { name: 'Mild' })).toHaveAttribute('aria-pressed', 'true')
    await expect(checkIn.getByRole('button', { name: /Schedule/ })).toBeVisible()
    await expect(checkIn.locator('summary')).toContainText('Mild stress')
  })

  // CIQ-266: Sick offers time off; the rider sets the days, the plan adjusts, and the days can
  // be changed later on the time-off card.
  test('sick: set the days off and change them', async ({ page }) => {
    await page.goto('/athlete')
    const checkIn = page.getByTestId('today-section').getByRole('region', { name: 'How you are today' })
    await checkIn.getByText('How are you today?').click()
    await checkIn.getByRole('group', { name: 'Illness' }).getByRole('button', { name: 'Sick', exact: true }).click()
    const ask = checkIn.getByRole('group', { name: 'Sick: need time off?' })
    await expect(ask).toBeVisible()
    await expect(ask.getByRole('spinbutton', { name: 'Days off' })).toHaveValue('3')
    await ask.getByRole('button', { name: 'One day more' }).click()
    await expect(ask.getByRole('spinbutton', { name: 'Days off' })).toHaveValue('4')
    await ask.getByRole('button', { name: 'Help me estimate' }).click()
    await ask.getByRole('group', { name: 'Fever?' }).getByRole('button', { name: 'Yes' }).click()
    await ask.getByRole('button', { name: 'Use this estimate' }).click()
    await expect(ask.getByRole('spinbutton', { name: 'Days off' })).toHaveValue('7')
    await ask.getByRole('button', { name: 'Adjust my plan' }).click()
    await expect(checkIn.getByLabel('Sick: time off')).toContainText('no training through')
    await expect(checkIn.getByLabel('Sick: time off')).toContainText('(7 days)')
    const card = page.getByRole('region', { name: 'Time off: illness' })
    await expect(card).toBeVisible()
    await expect(card.getByRole('spinbutton', { name: 'Days off' })).toHaveValue('7')
    await card.getByRole('button', { name: 'One day fewer' }).click()
    await expect(card.getByRole('spinbutton', { name: 'Days off' })).toHaveValue('6')
    await expect(checkIn.getByLabel('Sick: time off')).toContainText('(6 days)')
    await card.getByRole('button', { name: 'Easy riding only' }).click()
    await expect(checkIn.getByLabel('Sick: time off')).toContainText('easy riding only')
  })

  // CIQ-242: the Overview with and without each source. Each card and the stage has its own
  // empty state with one step; nothing is blank and nothing asks twice for what's connected.
  test.describe('Overview by what is connected', () => {
    const localIso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const dayFrom = n => { const d = new Date(); d.setDate(d.getDate() + n); return localIso(d) }
    const monday = (() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return localIso(d) })()
    const shift = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return localIso(d) }
    const isMonday = () => new Date().getDay() === 1
    const object = (route, rows) => route.fulfill({ json: (route.request().headers().accept ?? '').includes('pgrst.object') ? rows[0] ?? null : rows })

    // A 4-week plan that started last Monday, with a ride every day this week but Friday.
    async function withPlan(page) {
      const plan = { id: 'p1', name: 'Test base', start_date: shift(monday, -7), weeks_count: 4, goal_race_id: null, source_file: null,
        phases: [{ name: 'Base', startWeek: 1, endWeek: 4, focus: 'aerobic' }], weeks: [1, 2, 3, 4].map(w => ({ week: w, tssTarget: 400, note: '' })), ctl_target: null }
      await page.route(`${SUPABASE}/rest/v1/training_plans**`, route => (route.request().method() === 'GET' ? object(route, [plan]) : route.fallback()))
      const rows = [0, 1, 2, 3, 5, 6].map(i => ({ id: `w${i}`, date: shift(monday, i), kind: 'bike', name: i === 1 ? 'Threshold 3x10' : 'Endurance', plan_id: 'p1', key_session: i === 1,
        structure: i === 1
          ? { blocks: [{ id: 1, type: 'warmup', durationMin: 15, ftpPct: 60 }, { id: 2, type: 'hard_easy', sets: 3, workMin: 10, restMin: 5, workFtpPct: 100, restFtpPct: 55 }, { id: 3, type: 'cooldown', durationMin: 10, ftpPct: 50 }], totalMin: 70, tss: 80 }
          : { blocks: [{ id: 1, type: 'recovery', durationMin: 75, ftpPct: 68 }], totalMin: 75, tss: 55 } }))
      await page.route(`${SUPABASE}/rest/v1/workouts**`, route => (route.request().method() === 'GET' ? route.fulfill({ json: rows }) : route.fallback()))
    }
    // An Apple Watch with 30 mornings saved (CadenceIQ works its recovery out, CIQ-169).
    async function withWearable(page) {
      await page.route('**/api/apple/status', route => route.fulfill({ json: { connected: true, configured: true, connectedAt: '2026-11-01T00:00:00Z', lastDay: dayFrom(0) } }))
      const days = Array.from({ length: 30 }, (_, i) => ({ date: dayFrom(-i), source: 'apple', recovery_score: null, hrv_ms: 60 + (i % 5) * 3, resting_hr: 50 + (i % 3),
        sleep_hours: 7.5 - (i % 4) * 0.25, sleep_efficiency: null, sleep_performance: null, strain: null, calories: null, wake_time: null }))
      await page.route(`${SUPABASE}/rest/v1/recovery_days**`, route => {
        const params = new URL(route.request().url()).searchParams.getAll('date')
        const keep = d => params.every(p => {
          const [op, v] = [p.slice(0, p.indexOf('.')), p.slice(p.indexOf('.') + 1)]
          return op === 'eq' ? d.date === v : op === 'gte' ? d.date >= v : op === 'lte' ? d.date <= v : op === 'lt' ? d.date < v : true
        })
        return route.request().method() === 'GET' ? route.fulfill({ json: days.filter(keep) }) : route.fallback()
      })
    }
    const noRides = page => page.route(`${SUPABASE}/rest/v1/activities**`, route => (route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fallback()))
    const stage = page => page.getByTestId('stage-week')

    test('everything connected', async ({ page }) => {
      await withPlan(page)
      await withWearable(page)
      await page.goto('/athlete')
      await expect(page.getByTestId('card-fitness')).toContainText(/Fitness \d+/)
      await expect(page.getByTestId('card-week')).not.toContainText('No plan yet')
      await expect(page.getByTestId('card-body')).not.toContainText('No wearable yet')
      await expect(page.getByTestId('card-body').getByRole('button', { name: 'Tell us how you feel' })).toHaveCount(0)
      await expect(stage(page)).toContainText(/\d+ of \d+ TSS/)
      await expect(page.getByTestId('stage-empty')).toHaveCount(0)
      await expect(stage(page).getByRole('img', { name: /: \d+$/ }).first()).toBeAttached()
      // No KEY / ABSORB tags: Key is in the key day's text, a day without riding says Rest Day.
      await expect(stage(page)).not.toContainText(/KEY|ABSORB/)
      // The mock rider rides every day, so a past Friday (Saturday and Sunday) has a ride on it: Rest Day only reads before then.
      const fridayPast = [0, 6].includes(new Date().getDay())
      if (!fridayPast) await expect(page.getByTestId('stage-Fri')).toContainText('Rest Day')
      await expect(page.getByTestId('stage-Tue')).toContainText(/Tue( · today)? · Key/)
      if (test.info().project.name === 'phone') await expect(page.getByTestId('stage-Tue').getByTestId('stage-key')).toBeVisible()
      // CIQ-284: a phone lists each day's session and time under the profile; desktop has it in the columns.
      if (test.info().project.name === 'phone') {
        await expect(page.getByTestId('stage-row-Tue')).toContainText(/Threshold.*\d+h|Threshold.*\d+ ?min/)
        await expect(page.getByTestId('stage-row-Tue').getByLabel('Key session')).toBeVisible()
        if (!fridayPast) await expect(page.getByTestId('stage-row-Fri')).toContainText('Rest Day')
      } else await expect(page.getByTestId('stage-list')).toBeHidden()
      await stage(page).getByText('Details').click()
      await expect(stage(page).getByText(/TSS is a ride's training load/)).toBeVisible()
      await expect(page.getByTestId('week-overview').getByRole('button', { name: /Connect/ })).toHaveCount(0)
    })

    test('no wearable', async ({ page }) => {
      await withPlan(page)
      await page.goto('/athlete')
      await expect(page.getByTestId('card-fitness')).toContainText(/Fitness \d+/)
      await expect(page.getByTestId('card-week')).not.toContainText('No plan yet')
      await expect(page.getByTestId('card-week').getByTestId('coming-weeks')).toContainText('Next week')
      await expect(page.getByTestId('card-body')).toContainText('No wearable yet')
      await expect(page.getByTestId('card-body').getByRole('button', { name: 'Tell us how you feel' })).toBeVisible()
      await expect(page.getByTestId('stage-empty')).toHaveCount(0)
      await expect(stage(page).getByRole('img', { name: 'No recovery yet' }).first()).toBeAttached()
    })

    // Rides only: fitness, the days done on the stage and the check-in rings.
    test('no plan', async ({ page }) => {
      await page.goto('/athlete')
      await expect(page.getByTestId('card-fitness')).toContainText(/Fitness \d+/)
      await expect(page.getByTestId('card-week')).toContainText('No plan yet')
      await expect(page.getByTestId('card-week').getByRole('button', { name: 'Build my plan' })).toBeVisible()
      await expect(page.getByTestId('stage-empty')).toContainText('Build or upload a plan')
      await expect(page.getByTestId('stage-empty').getByRole('button', { name: 'Build my plan' })).toBeVisible()
      if (!isMonday()) await expect(stage(page).getByRole('img', { name: /, done/ })).toBeAttached()
      await expect(stage(page).getByRole('img', { name: 'No recovery yet' }).first()).toBeAttached()
    })

    test('a plan but no rides yet', async ({ page }) => {
      await withPlan(page)
      await noRides(page)
      await page.goto('/athlete')
      await expect(page.getByTestId('card-fitness')).toContainText('Building your baseline')
      await expect(page.getByTestId('card-fitness').getByRole('button', { name: 'Connect where you ride' })).toBeVisible()
      await expect(page.getByTestId('card-week')).not.toContainText('No plan yet')
      await expect(stage(page)).toContainText(/0 of \d+ TSS/)
      await expect(page.getByTestId('stage-empty')).toHaveCount(0)
    })

    // CIQ-283: with nothing at all, one setup panel replaces the cards, the stage and the today
    // bar, and each step is asked once.
    test('nothing connected', async ({ page }) => {
      await noRides(page)
      await page.goto('/athlete')
      const overview = page.getByTestId('week-overview')
      const firstRun = page.getByTestId('first-run')
      await expect(firstRun).toContainText('Set up your week')
      for (const id of ['card-fitness', 'card-week', 'card-body', 'stage-week', 'today-bar']) await expect(page.getByTestId(id)).toHaveCount(0)
      await expect(overview.getByRole('button', { name: 'Build my plan' })).toHaveCount(1)
      await expect(overview.getByRole('button', { name: 'Upload my plan' })).toHaveCount(1)
      await expect(overview.getByRole('button', { name: 'Connect where you ride' })).toHaveCount(1)
      await expect(firstRun.getByRole('button', { name: 'Tell us how you feel' })).toBeVisible()
      await expect(firstRun.getByRole('button', { name: 'Connect a wearable' })).toBeVisible()
      // How are you today? stays under the panel.
      await expect(page.getByTestId('today-section').getByRole('region', { name: 'How you are today' })).toBeVisible()
      // No jargon: TSS and CTL only where Details explains them.
      await expect(firstRun).not.toContainText(/\b(TSS|CTL)\b/)
      // The check-in step opens the three-tap morning check-in.
      await firstRun.getByRole('button', { name: 'Tell us how you feel' }).click()
      await expect(page.getByRole('dialog', { name: 'How do you feel this morning?' })).toBeVisible()
    })
  })

  // CIQ-240: the three-tap morning check-in, from the body card; the third tap saves it and
  // today's ring fills in from it.
  test('morning check-in', async ({ page }) => {
    await page.goto('/athlete')
    await page.getByTestId('card-body').getByRole('button', { name: 'Tell us how you feel' }).click()
    const sheet = page.getByRole('dialog', { name: 'How do you feel this morning?' })
    await expect(sheet).toBeVisible()
    await sheet.getByRole('group', { name: 'Sleep' }).getByRole('button', { name: 'Good' }).click()
    await sheet.getByRole('group', { name: 'Legs' }).getByRole('button', { name: 'Normal' }).click()
    await sheet.getByRole('group', { name: 'Energy' }).getByRole('button', { name: 'OK' }).click()
    await expect(sheet).toHaveCount(0)
    await expect(page.getByTestId('card-body')).toContainText('You felt good this morning')
    await expect(page.getByTestId('stage-week').getByRole('img', { name: 'from your check-in: 78' }).first()).toBeAttached()
  })

  // CIQ-241: the today bar keeps the plan unless fatigue is off normal: a head cold logged
  // today offers the easier choice, and Keep the plan saves the plan as the day's pick.
  test('today bar: easier swap when tired', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'wt', date: today, kind: 'bike', name: 'Threshold 3x10', plan_id: null, key_session: false,
        structure: { blocks: [{ id: 1, type: 'warmup', durationMin: 15, ftpPct: 60 }, { id: 2, type: 'hard_easy', sets: 3, workMin: 10, restMin: 5, workFtpPct: 100, restFtpPct: 55 }, { id: 3, type: 'cooldown', durationMin: 10, ftpPct: 50 }], totalMin: 70, tss: 80 } }] })
      : route.fallback())
    await page.route(`${SUPABASE}/rest/v1/schedule_days**`, route => {
      const req = route.request()
      if (req.method() !== 'GET' || new URL(req.url()).searchParams.get('date') !== `eq.${today}`) return route.fallback()
      const row = { user_id: ME, date: today, blocks: [], modifiers: { illness: 'mild' } }
      return route.fulfill({ json: (req.headers().accept ?? '').includes('pgrst.object') ? row : [row] })
    })
    await page.goto('/athlete')
    const bar = page.getByTestId('today-bar')
    await expect(bar).toContainText('Threshold 3x10')
    const swap = bar.getByTestId('today-swap')
    await expect(swap).toContainText(/More tired than usual: .*a head cold\./)
    await expect(swap).toContainText(/\w instead/)
    await expect(swap.getByRole('button', { name: 'Swap to easier' })).toBeVisible()
    await swap.getByRole('button', { name: 'Keep the plan' }).click()
    await expect(swap).toHaveCount(0)
    await expect(bar.getByRole('button', { name: 'Ride it' })).toBeVisible()
  })

  // CIQ-268: an empty garage draws a bike and offers both ways in.
  test('empty garage', async ({ page }) => {
    await page.goto('/equipment')
    const empty = page.getByTestId('garage-empty')
    await expect(empty.getByRole('heading', { name: 'Your garage is empty' })).toBeVisible()
    await expect(page.getByTestId('garage-summary')).toHaveText('Your bikes, their parts and what needs doing.')
    await expect(empty.getByRole('button', { name: 'Use example garage' })).toBeVisible()
    await empty.getByRole('button', { name: 'Add a bike' }).click()
    await expect(page.getByText('Add to Bikes')).toBeVisible()
  })

  // CIQ-187: the logo is home, from another page, another tab or an earlier day.
  // CIQ-191: the tour replays from the avatar menu over today's Overview; Esc ends it.
  test('Take the tour', async ({ page }) => {
    await page.goto('/equipment')
    await page.getByRole('button', { name: 'Your menu' }).click()
    await page.getByRole('button', { name: 'Take the tour' }).click()
    const tour = page.getByRole('dialog', { name: 'Your week at a glance' })
    await expect(tour).toBeVisible({ timeout: 15000 })
    await expect(page).toHaveURL(/\/athlete$/)
    await expect(tour.getByText(/Tour · 1 of \d/)).toBeVisible()
    await tour.getByRole('button', { name: 'Next' }).click()
    await expect(page.getByRole('dialog', { name: "This week's stage" })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('the logo goes to the Overview', async ({ page }) => {
    const logo = page.getByRole('link', { name: 'CadenceIQ, go to your Overview' })
    await page.goto('/equipment')
    await logo.click()
    await expect(page).toHaveURL(/\/athlete$/)
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')

    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await logo.click()
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')

  })

  // CIQ-134: left open over midnight, the Overview moves on to the new day.
  test('today rolls over at midnight', async ({ page }) => {
    const now = new Date()
    const late = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 40)
    const day = d => d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) // the Overview header's date
    await page.clock.install({ time: late })
    await page.goto('/athlete')
    await expect(page.getByTestId('week-overview')).toBeVisible()
    await expect(page.getByText(day(late), { exact: true }).first()).toBeVisible()
    await page.clock.runFor(30000)
    const next = new Date(late.getFullYear(), late.getMonth(), late.getDate() + 1, 12)
    await expect(page.getByText(day(next), { exact: true }).first()).toBeVisible()
    await expect(page.getByTestId('week-overview')).toBeVisible()
  })

  test('Training & Racing Calendar', async ({ page }) => {
    await page.goto('/athlete')
    // The tab reads just 'Calendar' on a phone.
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    const now = new Date()
    await expect(page.getByText(`${MONTHS[now.getMonth()]} ${now.getFullYear()}`, { exact: true }).first()).toBeVisible()
  })

  // CIQ-210: a planned ride says how it went: to plan, partly, off plan, or missed.
  test('Calendar: planned rides show how they went', async ({ page }) => {
    const ago = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    const bike = (id, date, name, tss) => ({ id, date, kind: 'bike', name, plan_id: null, key_session: false,
      structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 75, ftpPct: 75 }], totalMin: 75, tss } })
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [bike('w1', ago(1), 'Steady 75', 74), bike('w2', ago(2), 'Big day', 220), bike('w3', ago(7), 'Skipped spin', 50)] })
      : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await expect(page.getByLabel('Steady 75: To plan')).toBeVisible()
    await expect(page.getByLabel('Big day: Off plan')).toBeVisible()
    await expect(page.getByLabel('Skipped spin: Missed')).toBeVisible()
    // One item a day: the ride is inside its planned workout, which opens both.
    await page.getByLabel('Steady 75: To plan').click()
    await expect(page.getByText('Planned', { exact: true })).toBeVisible()
    await expect(page.getByText(/^Rode \d+ of 74 planned TSS/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Open the planned workout' })).toBeVisible()
  })

  // CIQ-201: a ride done in CadenceIQ shows each step's target against what was ridden.
  test('Calendar: a CadenceIQ ride step by step', async ({ page }) => {
    const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(18, 0, 0, 0)
    const date = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'w9', date, kind: 'bike', name: 'Over-unders', plan_id: null, key_session: false,
        structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 2, ftpPct: 50 }, { id: 2, type: 'recovery', durationMin: 2, ftpPct: 100 }], totalMin: 4, tss: 5 } }] })
      : route.fallback())
    await page.route(`${SUPABASE}/rest/v1/activities**`, route => {
      if (route.request().method() !== 'GET') return route.fallback()
      route.fulfill({ json: [{ id: 'c1', user_id: ME, source: 'cadenceiq', external_id: String(y.getTime()), name: 'Over-unders', sport: 'cycling', sport_type: 'ride', trainer: true,
        date, start_time: y.toISOString(), moving_time_s: 240, elapsed_time_s: 240, avg_power: 195, normalized_power: 205, workout_id: 'w9', samples_path: `${ME}/${y.getTime()}.json.gz` }] })
    })
    const t = Array.from({ length: 240 }, (_, i) => i)
    const file = gzipSync(JSON.stringify({ v: 2, start: y.getTime(), t, power: t.map(i => (i < 120 ? 130 : 240)), hr: t.map(() => 140), cadence: t.map(() => 90),
      step: t.map(i => (i < 120 ? 0 : 1)), target: t.map(i => (i < 120 ? 130 : 260)), steps: [{ dur: 120, v: 0.5 }, { dur: 120, v: 1 }] }))
    await page.route('**/ride-samples/**', route => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/gzip', body: file }) : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByLabel(/^Over-unders: /).click()
    const steps = page.getByRole('table', { name: 'Steps ridden' })
    await expect(steps).toBeVisible()
    await expect(steps.getByRole('row')).toHaveCount(3)
    await expect(steps.getByRole('row').nth(1)).toContainText('130 W')
    await expect(steps.getByRole('row').nth(2)).toContainText('260 W')
    await expect(steps.getByRole('row').nth(2)).toContainText('240 W')
    await expect(page.getByText('of the time in range')).toBeVisible()
  })

  // CIQ-247: an outdoor ride's route on its map (the map's tiles are stubbed with a blank style),
  // and drawn on its own when the map can't load.
  test('Calendar: an outdoor ride shows its route', async ({ page, isMobile }) => {
    const y = new Date(); y.setDate(y.getDate() - 1); y.setHours(9, 0, 0, 0)
    const date = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/activities**`, route => {
      if (route.request().method() !== 'GET') return route.fallback()
      route.fulfill({ json: [{ id: 'o1', user_id: ME, source: 'upload', external_id: String(y.getTime()), name: 'Canyon loop', sport: 'cycling', sport_type: 'cycling',
        date, start_time: y.toISOString(), moving_time_s: 3600, distance_m: 30000, avg_power: 190, normalized_power: 205, route: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' }] })
    })
    let down = true
    await page.route('https://tiles.openfreemap.org/**', route => down
      ? route.fulfill({ status: 503, body: '' })
      : route.fulfill({ json: { version: 8, sources: {}, layers: [] } }))
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await (isMobile ? page.getByRole('button', { name: /^cycling.*1h 0m/i }) : page.locator('p').filter({ hasText: /^1h 0m$/ })).first().click()
    await expect(page.getByRole('img', { name: 'The route ridden' })).toBeVisible()
    await expect(page.getByText("Couldn't load the map")).toBeVisible()
    down = false
    await page.getByText("Couldn't load the map").getByRole('button', { name: 'Retry' }).click()
    await expect(page.getByTestId('route-map')).toHaveAttribute('data-ready', 'true')
  })

  // CIQ-269 / CIQ-270: a posted event's card in the feed and in My profile: what it is, how hard and
  // fast, the description, the route on a map and as a download.
  test('Social: an event with its details and route, in the feed and in My profile', async ({ page }) => {
    const starts = new Date(Date.now() + 2 * 86400e3).toISOString()
    await serveEvents(page, [{ id: 'e1', group_id: null, user_id: ME, title: 'Airport loop', kind: 'invite', starts_at: starts,
      location: 'Coffee shop', details: 'Easy out, hard home.', url: null, created_at: new Date().toISOString(), route_id: 'r1',
      category: 'B', speed_min: '8.494', speed_max: '9.388', group_event_segments: [] }])
    await page.route(`${SUPABASE}/rest/v1/rpc/event_riders`, route => route.fulfill({ json: [{ user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null }] }))
    await page.route(`${SUPABASE}/rest/v1/group_routes**`, route => {
      const row = { id: 'r1', group_id: null, user_id: ME, name: 'Airport loop', line: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', elevations: null, length_m: 30000, climb_m: null, group_segments: [] }
      return route.fulfill({ json: (route.request().headers().accept ?? '').includes('pgrst.object') ? row : [row] })
    })
    await page.goto('/social')
    const posted = page.getByRole('article', { name: 'Airport loop' })
    await posted.scrollIntoViewIfNeeded()
    await expect(posted.getByText('Ride', { exact: true })).toBeVisible()
    await expect(posted.getByText('B · 30.6–33.8 km/h')).toBeVisible()
    await expect(posted.getByText('Easy out, hard home.')).toBeVisible()
    await expect(posted.getByTestId('route-map')).toHaveAttribute('data-ready', 'true')
    const download = page.waitForEvent('download')
    await posted.getByRole('button', { name: 'Download route (.gpx)' }).click()
    expect((await download).suggestedFilename()).toBe('Airport-loop.gpx')
    await page.getByRole('region', { name: 'Coming up' }).getByRole('button', { name: /Airport loop/ }).click()
    await expect(page.getByRole('region', { name: 'Opened event' }).getByRole('article', { name: 'Airport loop' })).toBeVisible()
    await expect(page.getByRole('article', { name: 'Airport loop' })).toHaveCount(1)
    await page.getByRole('tab', { name: 'My profile' }).click()
    await expect(page.getByText('Easy out, hard home.')).toBeVisible()
    // The map draws only near the screen (CIQ-269), and the page header pushes it below on a phone.
    await page.getByText('Easy out, hard home.').evaluate(el => el.scrollIntoView({ block: 'start' }))
    await expect(page.getByTestId('route-map')).toHaveAttribute('data-ready', 'true')
  })

  // CIQ-270: an event is posted from the feed, for friends, with its tag, intensity and speed.
  test('Social: post an event', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 26.25134, longitude: -81.8064 })
    let posted = null
    await page.route(`${SUPABASE}/rest/v1/group_events**`, route => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: [] })
      posted = route.request().postDataJSON()
      return route.fulfill({ status: 201, json: { id: 'new', user_id: ME, ...posted, group_event_segments: [] } })
    })
    await page.goto('/social')
    await page.getByRole('button', { name: 'Post an event' }).click()
    // CIQ-334: the form says what a post needs and marks the fields that are required.
    await expect(page.getByText('A post needs a title and where it starts.')).toBeVisible()
    await expect(page.getByText('Title (required)')).toBeVisible()
    await expect(page.getByText('Start location (required)')).toBeVisible()
    await page.getByLabel('Title').fill('Turkey cross')
    await page.getByLabel('Tag').selectOption('race')
    await page.getByLabel(/Intensity/).selectOption('A')
    await page.getByLabel(/Speed, at least/).fill('23')
    await page.getByRole('button', { name: 'Post event' }).click()
    await expect(page.getByText(/needs its BikeReg link/)).toBeVisible()
    await page.getByLabel('BikeReg link').fill('https://www.bikereg.com/turkey-cross')
    await page.getByRole('button', { name: 'Post event' }).click()
    await expect(page.getByText(/Say where it starts/)).toBeVisible()
    await page.getByRole('button', { name: 'Use my location' }).click()
    await expect(page.getByTestId('start-state')).toContainText('Start set')
    await page.getByRole('button', { name: 'Post event' }).click()
    await expect(page.getByRole('button', { name: 'Post event' })).toHaveCount(0)
    expect(posted).toMatchObject({ group_id: null, kind: 'race', category: 'A', speed_max: null })
    expect(posted.speed_min).toBe(6.389) // 23 km/h: the test rider is metric
    expect(posted).toMatchObject({ start_lat: 26.25134, start_lng: -81.8064 })
  })

  // CIQ-329: events are found by where they start, from any rider.
  test('Social: find events nearby', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 26.25, longitude: -81.8 })
    let asked = null
    await page.route(`${SUPABASE}/rest/v1/rpc/events_near**`, route => {
      asked = route.request().postDataJSON()
      return route.fulfill({ json: [{ id: 'n1', group_id: null, user_id: '33333333-3333-4333-8333-333333333333', title: 'Hour of power', kind: 'ride',
        starts_at: new Date(Date.now() + 86400e3).toISOString(), location: 'Coffee shop', details: null, url: null, created_at: new Date().toISOString(),
        route_id: null, category: null, speed_min: null, speed_max: null, start_lat: 26.3, start_lng: -81.8, group_event_segments: [] }] })
    })
    await page.goto('/social')
    await page.getByRole('button', { name: 'Find events' }).click()
    await expect(page.getByText('Where do you ride?')).toBeVisible()
    await page.getByRole('button', { name: 'Use my location' }).click()
    await expect(page.getByRole('article', { name: 'Hour of power' })).toBeVisible()
    await expect(page.getByText('Starts 5.6 km away')).toBeVisible()
    await expect(page.getByRole('article', { name: 'Hour of power' }).getByRole('button', { name: 'Going' })).toBeVisible()
    expect(asked).toMatchObject({ lat: 26.25, lng: -81.8, radius_m: 40000 })
  })

  // CIQ-275: bike deals: the empty state, posting a deal found online, and a friend's listing
  // next to the rider's own deal with its link opening at the shop with no referrer.
  test('Social: deals', async ({ page }) => {
    let posted = null
    const now = Date.now()
    const deals = []
    await page.route(`${SUPABASE}/rest/v1/deals**`, route => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: deals })
      posted = route.request().postDataJSON()
      const row = { id: 'd-new', user_id: ME, status: 'active', expires_at: new Date(now + 30 * 86400e3).toISOString(), created_at: new Date(now).toISOString(), ...posted }
      deals.unshift(row)
      return route.fulfill({ status: 201, json: row })
    })
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_riders`, route => route.fulfill({ json: [
      { user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null },
      { user_id: '22222222-2222-4222-8222-222222222222', first_name: 'Alex', last_initial: 'R', avatar_url: null },
    ] }))
    await page.goto('/social')
    await expect(page.getByTestId('social-hint')).toHaveText(/events and deals/)
    await expect(page.getByRole('article', { name: 'Alex R.: Canyon loop' })).toBeVisible()
    deals.push({ id: 'd-alex', user_id: '22222222-2222-4222-8222-222222222222', kind: 'listing', title: 'My old Tarmac, 54 cm', item_type: 'Bike',
      brand: 'Specialized', price: '1800.00', was_price: null, url: null, condition: 'good', area: 'Boulder', note: 'New chain in November.',
      audience: 'everyone', status: 'active', expires_at: new Date(now + 20 * 86400e3).toISOString(), created_at: new Date(now - 3600e3).toISOString() })
    await page.getByRole('button', { name: 'Share a deal' }).click()
    const form = page.getByTestId('deal-form')
    // CIQ-334: the button that opened the form chose its kind, so the form has no second switch for it.
    await expect(form.getByRole('radiogroup', { name: 'What are you posting' })).toHaveCount(0)
    await expect(form.getByText('Link to the deal (required)')).toBeVisible()
    await form.getByLabel('Title').fill('Carbon wheels, 40% off')
    await form.getByLabel('What it is').selectOption('Wheels')
    await form.getByLabel(/Deal price/).fill('899')
    await form.getByLabel(/Usual price/).fill('1499')
    await form.getByLabel('Link to the deal').fill('http://shop.example/wheels')
    await form.getByRole('button', { name: 'Post' }).click()
    await expect(form.getByRole('alert')).toHaveText(/https/)
    await form.getByLabel('Link to the deal').fill('https://www.shop.example/wheels')
    await form.getByLabel('Every CadenceIQ rider').check()
    await form.getByRole('button', { name: 'Post' }).click()
    await expect(page.getByTestId('deal-form')).toHaveCount(0)
    expect(posted).toMatchObject({ kind: 'link', title: 'Carbon wheels, 40% off', item_type: 'Wheels', price: 899, was_price: 1499, url: 'https://www.shop.example/wheels', audience: 'everyone', condition: null })
    expect(posted.user_id).toBeUndefined()
    const mine = page.getByRole('article', { name: 'Carbon wheels, 40% off' })
    await expect(mine.getByText('40% off', { exact: true })).toBeVisible()
    await expect(mine.getByText(/Leaves the list in 30 days/)).toBeVisible()
    const link = mine.getByTestId('deal-link')
    await expect(link).toHaveText(/View at shop\.example/)
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc')
    const theirs = page.getByRole('article', { name: 'My old Tarmac, 54 cm' })
    await expect(theirs.getByText(/Alex R\. · selling/)).toBeVisible()
    await expect(theirs.getByText('Bike · Specialized · Good · Boulder')).toBeVisible()
    await expect(theirs.getByRole('button', { name: 'Delete' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'My profile' }).click()
    await expect(page.getByTestId('deal-card')).toHaveCount(1)
    await expect(page.getByRole('article', { name: 'Carbon wheels, 40% off' })).toBeVisible()
  })

  // CIQ-276: Add to my wishlist copies a deal into My Garage: a part, or a bike for a bike.
  // CIQ-277: report someone else's deal once, block its poster, and the poster's own removed deal.
  test('Social: report a deal and block its poster', async ({ page }) => {
    const now = Date.now()
    const alex = '22222222-2222-4222-8222-222222222222'
    const deal = (id, extra) => ({ id, user_id: alex, was_price: null, url: null, condition: null, area: null, note: null, audience: 'everyone', brand: null,
      status: 'active', expires_at: new Date(now + 20 * 86400e3).toISOString(), created_at: new Date(now - 3600e3).toISOString(), removed_at: null, removed_reason: null, ...extra })
    let deals = [
      deal('d-wheels', { kind: 'link', title: 'Carbon wheels', item_type: 'Wheels', price: '99.00', url: 'https://cheap.example/wheels' }),
      deal('d-mine', { user_id: ME, kind: 'listing', title: 'My old saddle', item_type: 'Saddle', price: '40.00', condition: 'good',
        removed_at: new Date(now - 600e3).toISOString(), removed_reason: 'stolen' }),
    ]
    await page.route(`${SUPABASE}/rest/v1/deals**`, route => route.fulfill({ json: deals }))
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_riders`, route => route.fulfill({ json: [
      { user_id: alex, first_name: 'Alex', last_initial: 'R', avatar_url: null }, { user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null }] }))
    const reports = []
    await page.route(`${SUPABASE}/rest/v1/deal_reports**`, route => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: [] })
      reports.push(route.request().postDataJSON())
      return route.fulfill({ status: 201, body: '' })
    })
    const blocked = []
    await page.route(`${SUPABASE}/rest/v1/rpc/block_rider`, route => {
      blocked.push(route.request().postDataJSON())
      deals = deals.filter(d => d.user_id !== alex)
      return route.fulfill({ status: 204, body: '' })
    })
    await page.goto('/social')
    const note = page.getByTestId('deals-removed-note')
    await expect(note).toHaveText(/CadenceIQ removed one of your posts/)

    const wheels = page.getByRole('article', { name: 'Carbon wheels' })
    await wheels.getByTestId('deal-report').click()
    const form = wheels.getByTestId('report-form')
    await form.getByRole('button', { name: 'Send report' }).click()
    await expect(form.getByRole('alert')).toHaveText('Pick a reason')
    await form.getByLabel('Looks like a scam').check()
    await form.getByLabel(/Anything to add/).fill('  Way too cheap  ')
    await form.getByRole('button', { name: 'Send report' }).click()
    await expect(wheels.getByTestId('deal-reported')).toHaveText(/Reported/)
    await expect(wheels.getByTestId('report-form')).toHaveCount(0)
    expect(reports).toEqual([{ deal_id: 'd-wheels', reason: 'scam', note: 'Way too cheap' }])

    page.once('dialog', d => d.accept())
    await wheels.getByTestId('deal-block').click()
    await expect(page.getByRole('article', { name: 'Carbon wheels' })).toHaveCount(0)
    expect(blocked).toEqual([{ target: alex }])

    await note.getByRole('button', { name: 'See why in My profile' }).click()
    const mine = page.getByRole('article', { name: 'My old saddle' })
    await expect(mine.getByTestId('deal-removed')).toHaveText(/because it might be stolen goods/)
    await expect(mine.getByText('Removed: only you see it')).toBeVisible()
    await expect(mine.getByRole('button', { name: 'Delete' })).toBeVisible()
    for (const name of ['Edit', 'Mark sold', 'Renew', 'Report', 'Block']) await expect(mine.getByRole('button', { name })).toHaveCount(0)
  })

  // CIQ-279: questions on a listing: asking (contact details refused first, with the safety
  // note), and the seller answering the question waiting on their own listing.
  test('Social: ask about a listing and answer as the seller', async ({ page }) => {
    const now = Date.now()
    const alex = '22222222-2222-4222-8222-222222222222'
    const deal = (id, extra) => ({ id, user_id: alex, was_price: null, url: null, area: 'Boulder', note: null, audience: 'everyone', brand: null,
      status: 'active', expires_at: new Date(now + 20 * 86400e3).toISOString(), created_at: new Date(now - 3600e3).toISOString(),
      removed_at: null, removed_reason: null, photos: [], kind: 'listing', condition: 'good', ...extra })
    const deals = [
      deal('d-tarmac', { title: 'Tarmac SL7, 54 cm', item_type: 'Bike', price: '2400.00' }),
      deal('d-mine', { user_id: ME, title: 'My old saddle', item_type: 'Saddle', price: '40.00' }),
    ]
    await page.route(`${SUPABASE}/rest/v1/deals**`, route => route.fulfill({ json: deals }))
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_riders`, route => route.fulfill({ json: [
      { user_id: alex, first_name: 'Alex', last_initial: 'R', avatar_url: null }, { user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null }] }))
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_question_riders`, route => route.fulfill({ json: [
      { user_id: alex, first_name: 'Alex', last_initial: 'R', avatar_url: null }] }))
    const questions = [{ id: 'q-1', deal_id: 'd-mine', user_id: alex, parent_id: null, body: 'Does it fit a 30 mm seatpost?', created_at: new Date(now - 7200e3).toISOString() }]
    const posted = []
    await page.route(`${SUPABASE}/rest/v1/deal_questions**`, route => {
      const req = route.request()
      if (req.method() !== 'POST') return route.fulfill({ json: questions })
      const row = req.postDataJSON()
      posted.push(row)
      questions.push({ id: `q-${questions.length + 1}`, user_id: ME, created_at: new Date().toISOString(), ...row })
      return route.fulfill({ status: 201, body: '' })
    })
    await page.route(`${SUPABASE}/rest/v1/rpc/follows_list`, route => route.fulfill({ json: [] })) // no follow request in the count
    await page.goto('/social')
    // CIQ-295: the question waiting on my listing is counted on Social and My profile.
    await expect(page.getByTestId('nav-social-waiting')).toHaveText('1')
    await expect(page.getByRole('link', { name: 'Social, 1 question waiting for your answer' })).toBeVisible()
    await expect(page.getByTestId('profile-questions-waiting')).toHaveText('1')

    const tarmac = page.getByRole('article', { name: 'Tarmac SL7, 54 cm' })
    await tarmac.getByTestId('deal-questions-toggle').click()
    await expect(tarmac.getByTestId('deal-safety')).toHaveText(/meet somewhere public/)
    const ask = tarmac.getByLabel('Ask a question')
    await ask.fill('Can I test ride it? Text me on 555 123 4567')
    await tarmac.getByRole('button', { name: 'Ask', exact: true }).click()
    await expect(tarmac.getByRole('alert')).toHaveText(/phone numbers/)
    expect(posted).toEqual([])
    await ask.fill('Can I test ride it this weekend?')
    await tarmac.getByRole('button', { name: 'Ask', exact: true }).click()
    await expect(tarmac.getByTestId('deal-question')).toHaveText(/You.*Can I test ride it this weekend\?/)
    expect(posted).toEqual([{ deal_id: 'd-tarmac', body: 'Can I test ride it this weekend?', parent_id: null }])

    const mine = page.getByRole('article', { name: 'My old saddle' })
    const toggle = mine.getByTestId('deal-questions-toggle')
    await expect(toggle).toHaveText('1 question · 1 to answer')
    await toggle.click()
    await expect(mine.getByTestId('deal-question')).toHaveText(/Alex R\..*30 mm seatpost/)
    await expect(mine.getByLabel('Ask a question')).toHaveCount(0)
    await mine.getByLabel('Answer').fill('Yes, it has standard rails.')
    await mine.getByRole('button', { name: 'Send' }).click()
    await expect(toggle).toHaveText('1 question')
    expect(posted[1]).toEqual({ deal_id: 'd-mine', body: 'Yes, it has standard rails.', parent_id: 'q-1' })
    await expect(page.getByTestId('nav-social-waiting')).toHaveCount(0)
    await expect(page.getByTestId('profile-questions-waiting')).toHaveCount(0)
  })

  test('Social: sell my own with photos, view them, delete it', async ({ page }) => {
    const now = Date.now()
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')
    let deals = []
    const patches = []
    await page.route(`${SUPABASE}/rest/v1/deals**`, async route => {
      const req = route.request()
      if (req.method() === 'POST') {
        const row = { ...req.postDataJSON(), id: 'd-new', user_id: ME, status: 'active', photos: [], removed_at: null, removed_reason: null,
          expires_at: new Date(now + 30 * 86400e3).toISOString(), created_at: new Date(now).toISOString() }
        deals = [row]
        return route.fulfill({ status: 201, json: row })
      }
      if (req.method() === 'PATCH') {
        patches.push(req.postDataJSON())
        deals = deals.map(d => ({ ...d, ...req.postDataJSON() }))
        return route.fulfill({ status: 204, body: '' })
      }
      if (req.method() === 'DELETE') { deals = []; return route.fulfill({ status: 204, body: '' }) }
      return route.fulfill({ json: deals })
    })
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_riders`, route => route.fulfill({ json: [{ user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null }] }))
    const uploads = []
    const removed = []
    await page.route(`${SUPABASE}/storage/v1/**`, route => {
      const req = route.request()
      const path = new URL(req.url()).pathname.replace('/storage/v1/object/', '')
      if (path.startsWith('sign/') && req.method() === 'GET') return route.fulfill({ contentType: 'image/png', body: PNG })
      if (path.startsWith('sign/')) {
        return route.fulfill({ json: req.postDataJSON().paths.map(p => ({ path: p, signedURL: `/object/sign/deal-photos/${p}?token=t`, error: null })) })
      }
      if (path.startsWith('list/')) return route.fulfill({ json: uploads.map((p, i) => ({ id: String(i), name: p.split('/').pop() })) })
      if (req.method() === 'DELETE') { removed.push(...req.postDataJSON().prefixes); return route.fulfill({ json: [] }) }
      uploads.push(path.replace('deal-photos/', ''))
      return route.fulfill({ json: { Key: path, Id: 'x' } })
    })

    await page.goto('/social')
    await page.getByRole('button', { name: 'Sell my own' }).first().click()
    const form = page.getByTestId('deal-form')
    await form.getByLabel('Title').fill('Spare wheelset')
    await form.getByTestId('deal-photo-input').setInputFiles([
      { name: 'one.png', mimeType: 'image/png', buffer: PNG }, { name: 'two.png', mimeType: 'image/png', buffer: PNG },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') }])
    await expect(form.getByTestId('deal-photo-chosen')).toHaveCount(2)
    await expect(form.getByRole('alert')).toHaveText(/must be images/)
    await expect(form.getByText(/· 2 of 4 photos/)).toBeVisible()
    await form.getByRole('button', { name: 'Remove photo 2' }).click()
    await expect(form.getByTestId('deal-photo-chosen')).toHaveCount(1)
    await form.getByRole('button', { name: 'Post' }).click()

    const card = page.getByRole('article', { name: 'Spare wheelset' })
    await expect(card.getByTestId('deal-photo')).toHaveCount(1)
    expect(uploads).toHaveLength(1)
    expect(uploads[0]).toMatch(new RegExp(`^${ME}/d-new/[0-9a-f-]{36}\\.jpg$`))
    expect(patches).toEqual([{ photos: uploads }])

    await card.getByTestId('deal-photo').click()
    const viewer = page.getByTestId('deal-photo-viewer')
    await expect(viewer).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(viewer).toHaveCount(0)

    page.once('dialog', d => d.accept())
    await card.getByRole('button', { name: 'Delete' }).click()
    await expect(page.getByRole('article', { name: 'Spare wheelset' })).toHaveCount(0)
    expect(removed).toEqual(uploads)
  })

  test('Social: save a deal to my garage wishlist', async ({ page }) => {
    const now = Date.now()
    const alex = '22222222-2222-4222-8222-222222222222'
    const deal = (id, extra) => ({ id, user_id: alex, was_price: null, url: null, condition: null, area: null, note: null, audience: 'everyone',
      status: 'active', expires_at: new Date(now + 20 * 86400e3).toISOString(), created_at: new Date(now - 3600e3).toISOString(), ...extra })
    await page.route(`${SUPABASE}/rest/v1/deals**`, route => route.fulfill({ json: [
      deal('d-bike', { kind: 'listing', title: 'My old Tarmac, 54 cm', item_type: 'Bike', brand: 'Specialized', price: '1800.00', condition: 'good', area: 'Boulder' }),
      deal('d-wheels', { kind: 'link', title: 'Carbon wheels', item_type: 'Wheels', brand: 'Zipp', price: '899.00', was_price: '1499.00', url: 'https://www.shop.example/wheels' }),
    ] }))
    await page.route(`${SUPABASE}/rest/v1/rpc/deal_riders`, route => route.fulfill({ json: [{ user_id: alex, first_name: 'Alex', last_initial: 'R', avatar_url: null }] }))
    const parts = []
    const sent = []
    await page.route(`${SUPABASE}/rest/v1/parts**`, route => {
      if (route.request().method() !== 'POST') return route.fulfill({ json: parts })
      const body = route.request().postDataJSON()
      sent.push(body)
      const row = { id: `p-${parts.length + 1}`, build_id: null, build_slot: null, ...body }
      parts.push(row)
      return route.fulfill({ status: 201, json: row })
    })
    await page.goto('/social')
    const bike = page.getByRole('article', { name: 'My old Tarmac, 54 cm' })
    await bike.getByTestId('deal-wishlist').click()
    await expect(bike.getByTestId('deal-saved')).toHaveText(/On your wishlist/)
    const wheels = page.getByRole('article', { name: 'Carbon wheels' })
    await wheels.getByTestId('deal-wishlist').click()
    await expect(wheels.getByTestId('deal-saved')).toBeVisible()
    expect(sent[0]).toMatchObject({ name: 'My old Tarmac, 54 cm', type: 'Bike', status: 'wishlist', price: 1800, condition: 'Good', url: null, from_deal: 'listing' })
    expect(sent[1]).toMatchObject({ name: 'Carbon wheels', type: 'Wheels', status: 'wishlist', brand: 'Zipp', price: 899, url: 'https://www.shop.example/wheels', from_deal: 'link' })
    for (const body of sent) expect(JSON.stringify(body)).not.toMatch(/d-bike|d-wheels|2222/)

    await bike.getByTestId('deal-saved').click()
    await expect(page).toHaveURL(/\/equipment/)
    const bikes = page.getByTestId('bike-wishlist')
    await expect(bikes.getByTestId('wishlist-bike')).toHaveCount(1)
    await expect(bikes.getByText('Specialized · Good · From a listing on CadenceIQ')).toBeVisible()
    await expect(page.getByText('Zipp · From a deal on CadenceIQ')).toBeVisible()
    // The garage's own bikes are untouched: the bike on the wishlist is not one of them.
    await expect(page.getByTestId('garage-summary')).not.toHaveText(/2 bikes/)
  })

  // CIQ-223: drag a planned ride to another day (mouse, and a held finger), then clear the week.
  test('Calendar: move a workout and clear the week', async ({ page, isMobile }) => {
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const now = new Date()
    // Tomorrow: no ride on it yet, so the moved session stays a plan.
    const other = new Date(now); other.setDate(now.getDate() + 1)
    const row = date => ({ id: 'mv', date, kind: 'bike', name: 'Tempo blocks', plan_id: null, key_session: false,
      structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 60, ftpPct: 75 }], totalMin: 60, tss: 56 } })
    const writes = []
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => {
      const req = route.request()
      if (req.method() === 'GET') return route.fulfill({ json: [row(iso(now))] })
      writes.push({ method: req.method(), url: req.url(), body: req.postDataJSON() })
      return req.method() === 'PATCH' ? route.fulfill({ json: row(req.postDataJSON().date) }) : route.fulfill({ status: 204 })
    })
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    const card = day => page.locator(`[data-date="${day}"]`).getByText('Tempo blocks', { exact: true })
    await expect(card(iso(now))).toBeVisible()
    await card(iso(now)).evaluate(el => el.scrollIntoView({ block: 'center' })) // both days on screen, for a touch
    const from = await card(iso(now)).boundingBox()
    const to = await page.locator(`[data-date="${iso(other)}"]`).boundingBox()
    const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
    const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
    if (isMobile) {
      const touch = await page.context().newCDPSession(page)
      const send = (type, p) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
      await send('touchStart', a)
      await page.waitForTimeout(500) // the hold that starts a drag
      for (let i = 1; i <= 5; i++) await send('touchMove', { x: a.x + (b.x - a.x) * i / 5, y: a.y + (b.y - a.y) * i / 5 })
      await expect(page.getByRole('status').filter({ hasText: 'Move to' })).toBeVisible()
      await send('touchEnd')
    } else {
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y, { steps: 5 })
      await expect(page.getByRole('status').filter({ hasText: 'Move to' })).toBeVisible()
      await page.mouse.up()
    }
    await expect(card(iso(other))).toBeVisible()
    await expect(card(iso(now))).toHaveCount(0)
    expect(writes).toHaveLength(1)
    expect(writes[0].body.date).toBe(iso(other))

    // Clear week: in the Total column, or in the phone week's header.
    const day = page.locator(`[data-date="${iso(other)}"]`)
    const week = isMobile ? page.getByTestId('phone-week').filter({ has: day }) : day.locator('xpath=../..')
    await week.getByRole('button', { name: 'Clear week' }).click()
    const confirm = page.getByRole('dialog', { name: 'Clear week' })
    await expect(confirm).toContainText('Tempo blocks')
    await confirm.getByRole('button', { name: 'Clear 1 item' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(card(iso(other))).toHaveCount(0)
    expect(writes.at(-1).method).toBe('DELETE')
  })

  // CIQ-214: a PT and mobility session on the calendar, ticked off from its tile.
  test('Calendar: tick off a PT and mobility session', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'm1', date: today, kind: 'mobility', name: 'Hip mobility', plan_id: null, key_session: false,
        structure: { duration: 20, exercises: [{ id: 1, name: 'Pigeon pose', amount: '2 × 60 s each side' }] } }] })
      // The database answers an update with the whole row, id included.
      : route.fulfill({ json: { id: 'm1', ...route.request().postDataJSON() } }))
    const saved = []
    page.on('request', r => { if (r.url().includes('/rest/v1/workouts') && r.method() !== 'GET') saved.push(r.postDataJSON()) })
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    const tick = page.getByRole('checkbox', { name: 'Hip mobility: done' }).first()
    await expect(tick).toHaveAttribute('aria-checked', 'false')
    await tick.click()
    await expect(tick).toHaveAttribute('aria-checked', 'true')
    await expect.poll(() => saved.some(b => JSON.stringify(b).includes('"done":true'))).toBe(true)
    await page.getByText('Hip mobility').first().click()
    await expect(page.getByText('Pigeon pose')).toBeVisible()
    await expect(page.getByText('· Done')).toBeVisible()
    await page.getByRole('button', { name: 'Edit' }).click()
    await expect(page.getByRole('textbox', { name: 'Exercise' })).toHaveValue('Pigeon pose')
  })

  // CIQ-288: add, copy and delete work without hover or right-click.
  test('Calendar: add, copy and delete without hover or right-click', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'm1', date: today, kind: 'mobility', name: 'Hip mobility', plan_id: null, key_session: false,
        structure: { duration: 20, exercises: [] } }] })
      : route.fulfill({ json: [] }))
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    // The Add button is on every day, with no hover
    const add = page.getByTestId('day-add').first()
    await expect(add).toBeVisible()
    expect((await add.boundingBox()).height).toBeGreaterThanOrEqual(24)
    // An empty day opens the Add menu on a tap
    await page.locator('[data-date]').filter({ hasNot: page.getByText('Hip mobility') }).nth(10).click({ position: { x: 20, y: 20 } })
    await expect(page.getByText('What would you like to add?')).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()
    // Copy is a button on the opened item
    await page.getByText('Hip mobility').first().click()
    await expect(page.getByTestId('item-copy')).toBeVisible()
  })

  // CIQ-290: with no rides and nothing planned the calendar's Today strip doesn't guess.
  test('Calendar: no Today strip when there is nothing to say', async ({ page }) => {
    await page.route(`${SUPABASE}/rest/v1/activities**`, route => route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fallback())
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    // CIQ-293: one short line with its steps, not weeks of blank cells
    await expect(page.getByTestId('calendar-empty')).toContainText('Nothing on your calendar yet')
    await expect(page.getByRole('button', { name: 'Upload .fit files' })).toBeVisible()
    await expect(page.getByTestId('day-add')).toHaveCount(0)
    await expect(page.getByText('Yesterday', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Long ride')).toHaveCount(0)
    await page.getByRole('button', { name: 'Add your first session' }).click()
    await expect(page.getByText('What would you like to add?')).toBeVisible()
  })

  // CIQ-289: on a phone the calendar lists each day in full, with the week's totals.
  test('Calendar: a phone lists the days in full', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout')
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'b1', date: today, kind: 'bike', name: 'Threshold 3 x 10 min', plan_id: null, key_session: true,
        structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 75, ftpPct: 68 }], totalMin: 75, tss: 80 } }] })
      : route.fulfill({ json: [] }))
    await page.goto('/athlete')
    await expect(page.getByRole('tab', { name: 'Analytics' })).toBeVisible()
    expect((await page.getByRole('tab', { name: 'Analytics' }).boundingBox()).width).toBeGreaterThan(50)
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    const week = page.getByTestId('phone-week').filter({ has: page.locator(`[data-date="${today}"]`) })
    await expect(week).toContainText('Planned')
    await expect(week.getByText('Threshold 3 x 10 min')).toBeVisible() // the whole name, not 'T…'
    await expect(week.getByLabel('Key session').first()).toBeVisible()
  })

  // CIQ-213: Remove plan in the Training plan box says what goes and what stays.
  test('Calendar: remove the training plan', async ({ page }) => {
    const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    const session = (id, date) => ({ id, date, kind: 'bike', name: `Plan ride ${id}`, plan_id: 'p1', key_session: false,
      structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 60, ftpPct: 65 }], totalMin: 60 } })
    await page.route(`${SUPABASE}/rest/v1/training_plans**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: { id: 'p1', name: 'Spring build', start_date: iso(-14), weeks_count: 8, goal_race_id: null, source_file: 'plan.csv', phases: [], weeks: [], ctl_target: null } })
      : route.fallback())
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [session('a', iso(-3)), session('b', iso(1)), session('c', iso(3))] })
      : route.fallback())
    let removed = null
    await page.route(`${SUPABASE}/rest/v1/rpc/remove_training_plan`, route => {
      removed = JSON.parse(route.request().postData())
      route.fulfill({ json: 2 })
    })
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await expect(page.getByText('Uploaded · plan.csv')).toBeVisible()
    // CIQ-225: the plan is one line under the season's weeks, not a box beside an empty area.
    expect((await page.getByRole('group', { name: 'Training plan' }).boundingBox()).height).toBeLessThan(110)
    await page.getByRole('button', { name: 'Remove plan' }).click()
    const confirm = page.getByRole('group', { name: 'Remove plan' })
    await expect(confirm).toContainText("This deletes the plan's 2 upcoming sessions.")
    await expect(confirm).toContainText('already done stay on your calendar')
    await confirm.getByRole('button', { name: 'Remove plan' }).click()
    await expect(page.getByRole('button', { name: 'Upload my plan' })).toBeVisible()
    expect(removed).toEqual({ target: 'p1', from_date: iso(0) })
  })

  // CIQ-219: an uploaded plan's settings change before its sessions are added.
  test('Calendar: adjust an uploaded plan before adding it', async ({ page }) => {
    let created = null
    await page.route(`${SUPABASE}/rest/v1/rpc/create_training_plan`, route => {
      created = JSON.parse(route.request().postData())
      route.fulfill({ json: 'p9' })
    })
    const csv = [
      'type,week,day,title,sport,duration,structure,key,tss,notes',
      'plan,,,Spring build,,,,,,',
      'phase,1-2,,Base,,,,,,',
      '1,Tue,Sweet spot,bike,1:00,15m Z2; 2x(10m 90%; 5m Z1); 15m Z2,yes,,',
      '1,Thu,Endurance,bike,1:00,60m Z2,,,',
      '1,Thu,Strength,gym,0:45,,,,',
      '2,Sat,Long ride,bike,3:00,3h Z2,,,',
    ].map(l => (l.startsWith('1,') || l.startsWith('2,') ? `,${l}` : l)).join('\n')
    // A race on week 2's Saturday (the long ride): its session is skipped unless added too.
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const monday = new Date(); monday.setHours(12, 0, 0, 0)
    if (monday.getDay() !== 1) monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7))
    const raceDay = new Date(monday); raceDay.setDate(monday.getDate() + 12)
    await page.route(`${SUPABASE}/rest/v1/races**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'r1', name: 'Spring classic', date: iso(raceDay), priority: 'B', event_type: 'Road Race', registered: true, source: 'manual' }] })
      : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByRole('button', { name: 'Upload my plan' }).first().click()
    await page.getByLabel('Plan file').setInputFiles({ name: 'spring.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    const settings = page.getByRole('group', { name: 'Plan settings' })
    await expect(settings.getByLabel('Plan name')).toHaveValue('Spring build')
    await settings.getByLabel('Plan name').fill('My spring')
    await settings.getByRole('button', { name: 'Ride on Thu' }).click()
    await expect(settings.getByText('Mon, Wed, Thu, Fri and Sun')).toBeVisible()
    await expect(page.getByText('Adjusted: Thu rest day: 2 sessions left out')).toBeVisible()
    await expect(page.getByText('Race: Spring classic')).toBeVisible()
    await expect(page.getByRole('button', { name: /^Add 1 session and 12 rest days/ })).toBeVisible()
    await page.getByRole('group', { name: /the plan's session/ }).getByRole('button', { name: 'Add it too' }).click()
    await page.getByRole('button', { name: /^Add 2 sessions and 12 rest days/ }).click()
    await expect.poll(() => created).not.toBe(null)
    expect(created.plan.name).toBe('My spring')
    const start = new Date(`${created.plan.start_date}T12:00:00`)
    const thu = new Date(start); thu.setDate(start.getDate() + 3)
    // Every plan day without a ride or strength session is a Rest day: 14 days less Tue (week 1) and the race day (week 2's Sat).
    expect(created.sessions.filter(s => s.kind !== 'rest').map(s => s.name).sort()).toEqual(['Long ride', 'Sweet spot'])
    expect(created.sessions.filter(s => s.kind === 'rest')).toHaveLength(12)
    expect(created.sessions.some(s => s.kind === 'rest' && s.date === iso(thu))).toBe(true)
    expect(created.sessions.some(s => s.kind === 'gym')).toBe(false)
  })

  // CIQ-199: a planned workout not ridden yet opens with Ride it now.
  test('Calendar: Ride it now on a planned workout', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'w1', date: today, kind: 'bike', name: 'Threshold 2 × 10', plan_id: null, key_session: false,
        structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 10, ftpPct: 55 }, { id: 2, type: 'hard_easy', sets: 2, workMin: 10, workFtpPct: 95, restMin: 5, restFtpPct: 50 }], totalMin: 40 } }] })
      : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByText('Threshold 2 × 10').first().click()
    // Below the builder, under Save workout.
    const save = await page.getByRole('button', { name: 'Save workout' }).boundingBox()
    const ride = await page.getByRole('button', { name: 'Ride it now' }).boundingBox()
    expect(ride.y).toBeGreaterThan(save.y)
    await page.getByRole('button', { name: 'Ride it now' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await expect(view.getByRole('heading', { name: 'Threshold 2 × 10' })).toBeVisible()
    await expect(view.getByText('1. Connect your devices')).toBeVisible()
    await view.getByRole('button', { name: 'Cancel' }).click()
    await expect(view).toHaveCount(0)
  })

  // CIQ-244: blocks dragged into place or moved by the handle's arrow keys, and % FTP typed in.
  test('Calendar: star a ride as a key session', async ({ page, isMobile }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const row = { id: 'k1', date: today, kind: 'bike', name: 'Star me', plan_id: null, key_session: false,
      structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 60, ftpPct: 60 }], totalMin: 60 } }
    const saved = []
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => {
      if (route.request().method() === 'GET') return route.fulfill({ json: [row] })
      if (route.request().method() !== 'PATCH') return route.fallback()
      saved.push(route.request().postDataJSON())
      return route.fulfill({ json: { ...row, ...saved.at(-1) } })
    })
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByText('Star me').last().click()
    const star = page.getByRole('button', { name: 'Key session', exact: true })
    await star.click()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    expect(saved.at(-1).key_session).toBe(true)
    await page.getByRole('button', { name: '✕' }).first().click()
    if (isMobile) await expect(page.getByLabel('Key session', { exact: true }).first()).toBeVisible()
    else await expect(page.getByTitle('Key session', { exact: true })).toContainText('Key')
    await page.screenshot({ path: `test-results/key-${test.info().project.name}.png` })
  })

  test('Calendar: the workout builder reorders blocks and takes a typed % FTP', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'w1', date: today, kind: 'bike', name: 'Build me', plan_id: null, key_session: false,
        structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 10, ftpPct: 55 }, { id: 2, type: 'hard', durationMin: 10, ftpPct: 95 }], totalMin: 20 } }] })
      : route.fallback())
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByText('Build me').first().click()
    const handles = page.getByRole('button', { name: /^Move / })
    const order = () => handles.evaluateAll(els => els.map(el => el.getAttribute('aria-label').slice(5)))
    await expect.poll(order).toEqual(['Recovery', 'Hard'])
    // From the palette to the top of the timeline.
    const from = page.getByRole('button', { name: /Cooldown$/ })
    await from.scrollIntoViewIfNeeded()
    const a = await from.boundingBox(), b = await handles.first().boundingBox()
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + 40, b.y - 4, { steps: 8 })
    await page.mouse.up()
    await expect.poll(order).toEqual(['Cooldown', 'Recovery', 'Hard'])
    await handles.first().press('ArrowDown')
    await expect.poll(order).toEqual(['Recovery', 'Cooldown', 'Hard'])
    const pct = page.getByRole('textbox', { name: '% FTP' }).last()
    await pct.fill('137')
    await pct.press('Enter')
    await expect(pct).toHaveValue('137')
  })

  test('Analytics', async ({ page }) => {
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await expect(page.getByText('Performance management chart')).toBeVisible()
    await expect(page.locator('.recharts-wrapper').first()).toBeVisible()
    // CIQ-296: the numbers are in the navy page header, not in tiles on the tab.
    const hero = page.getByTestId('analytics-hero')
    await expect(hero.getByText('Fitness (CTL)')).toBeVisible()
    await expect(hero.getByText('Form (TSB)')).toBeVisible()
    // CIQ-298: the lines say what they are where they end.
    await expect(page.locator('.recharts-wrapper').first().getByText(/^CTL \d+$/)).toBeVisible()
    await expect(page.locator('.recharts-wrapper').first().getByText(/^ATL \d+$/)).toBeVisible()
    // CIQ-201: the power curve from the rides that keep their best efforts.
    await page.getByRole('tab', { name: 'Performance' }).click()
    await expect(page.getByText('Power curve')).toBeVisible()
    await expect(page.getByTestId('analytics-hero').getByText('260 W')).toBeVisible()
    await expect(page.getByLabel('Best 20 min')).toContainText('285')
    await expect(page.getByLabel('Best 60 min')).toContainText('240')
    // CIQ-192: the Journal is a grid of the last 90 days, the day table behind a toggle.
    await page.getByRole('tab', { name: 'Journal' }).click()
    const grid = page.getByRole('grid')
    await expect(grid).toBeVisible()
    await expect(grid.getByRole('gridcell')).toHaveCount(90)
    await expect(page.getByRole('table')).toHaveCount(0)
    await page.getByRole('button', { name: 'Show every day' }).click()
    await expect(page.getByRole('button', { name: 'Hide every day' })).toBeVisible()
  })

  // CIQ-303: the charts draw in once, the range selector's block slides, and reduced motion turns the motion off.
  test('Analytics: motion', async ({ page }) => {
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    const draw = page.locator('.ciq-draw').first()
    await expect(draw).toBeVisible()
    expect(await draw.evaluate(el => getComputedStyle(el).animationDuration)).toBe('0.4s')
    await page.getByRole('button', { name: '12W' }).click()
    await expect(page.getByRole('button', { name: '12W' })).toHaveAttribute('aria-pressed', 'true')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await draw.evaluate(el => parseFloat(getComputedStyle(el).animationDuration))).toBeLessThan(0.001)
  })

  // CIQ-255: Analytics worked out partly from a Wahoo ride says so, with a link to Wahoo; without one, nothing.
  test('Analytics: Wahoo attribution', async ({ page }) => {
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await expect(page.getByText('Performance management chart')).toBeVisible()
    await expect(page.getByTestId('wahoo-notice')).toHaveCount(0)
    const wahooRide = { ...mockRides[0], id: 'w1', source: 'wahoo', external_id: '991', name: 'Morning ride', sport_type: 'ride', trainer: false, best_efforts: null }
    await page.route(`${SUPABASE}/rest/v1/activities**`, route => route.request().method() === 'GET'
      ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([...mockRides.slice(1), wahooRide]) })
      : route.fallback())
    await page.reload()
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    const notice = page.getByTestId('wahoo-notice')
    await expect(notice).toContainText('Ride data from Wahoo.')
    await expect(notice.getByRole('link', { name: 'wahoofitness.com' })).toHaveAttribute('href', 'https://www.wahoofitness.com')
  })

  // CIQ-215: My Lab: add a lactate test with its report, then switch it on for rides.
  test('Analytics: My Lab', async ({ page }) => {
    const writes = []
    page.on('request', r => { if (r.url().includes('/rest/v1/lab_tests') && r.method() !== 'GET') writes.push(r.postDataJSON()) })
    const uploads = []
    page.on('request', r => { if (r.url().includes('/storage/v1/object/lab-reports/') && r.method() === 'POST') uploads.push(r.url()) })
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await page.getByRole('tab', { name: 'My Lab' }).click()
    await expect(page.getByTestId('lab-empty').getByText('No lab tests yet')).toBeVisible()
    await page.getByRole('button', { name: 'Add a lab test' }).click()
    await expect(page.getByRole('radio', { name: 'Lactate test' })).toHaveAttribute('aria-checked', 'true')
    // CIQ-220: the report comes first and fills the form in (a Word report, read in the browser).
    const d = new Date(); d.setDate(d.getDate() - 10)
    const tested = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const para = t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`
    const docx = Buffer.from(zipSync({
      'word/document.xml': strToU8(`<?xml version="1.0"?><w:document xmlns:w="w"><w:body>${[
        'Lactate threshold report', 'Laboratory: Peak Sports Science', `Test date: ${tested}`,
        'LT1 (aerobic threshold): 190 W at 138 bpm', 'LT2 (anaerobic threshold): 272 W, 168 bpm',
      ].map(para).join('')}</w:body></w:document>`),
    }))
    await page.getByLabel('Report file').setInputFiles({ name: 'lactate.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: docx })
    await expect(page.getByText(/Filled in the date, the lab and 4 numbers from the report/)).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'LT1 power' })).toHaveValue('190')
    await expect(page.getByRole('textbox', { name: 'LT2 heart rate' })).toHaveValue('168')
    await page.getByRole('textbox', { name: 'LT2 power' }).fill('180')
    await page.getByRole('button', { name: 'Save test' }).click()
    await expect(page.getByText('The second threshold must be above the first')).toBeVisible()
    await page.getByRole('textbox', { name: 'LT2 power' }).fill('272')
    await page.getByRole('button', { name: 'Save test' }).click()
    const card = page.getByRole('article', { name: 'Lactate test' })
    await expect(card).toContainText('272')
    await expect(card.getByRole('button', { name: 'lactate.docx' })).toBeVisible()
    expect(uploads.length).toBe(1)
    expect(writes[0]).toMatchObject({ kind: 'lactate', lab: 'Peak Sports Science', results: { lt1Watts: 190, lt1Hr: 138, lt2Watts: 272, lt2Hr: 168 }, report_name: 'lactate.docx' })
    expect(writes[0].test_date).toBe(tested)
    await card.getByRole('checkbox', { name: /Use in rides/ }).click()
    await expect(card.getByRole('checkbox', { name: /Use in rides/ })).toBeChecked()
    await expect(card.getByText('Its thresholds are the ones your rides use')).toBeVisible()
    expect(writes.some(w => w.use_in_rides === true)).toBe(true)
  })

  test('My Garage', async ({ page }) => {
    await page.goto('/equipment')
    await expect(page.getByText('Parts & builds').first()).toBeVisible()
  })

  // CIQ-259: one order (attention, bikes, equipment, parts & builds, the upgrade test, help), a
  // closed card's glance, and Wear / Fit / Details tabs with Retire kept in Details.
  test('My Garage layout', async ({ page }) => {
    const mi = x => x * 1609.344
    const bike = (id, name, category, extra = {}) => ({ id, user_id: ME, name, category, purchased_on: '2025-03-01', base_distance_m: mi(4200), groupset: null, wheelset: null, retired_on: null, strava_gear_id: null, photo_path: null, default_outdoor: false, default_indoor: false, ...extra })
    const comp = (id, bikeId, name, base, limit) => ({ id, user_id: ME, bike_id: bikeId, name, installed_on: '2025-03-01', installed_with_bike: false, base_distance_m: mi(base), limit_m: mi(limit), note: '', retired_on: null })
    await page.route(`${SUPABASE}/rest/v1/bikes**`, r => r.request().method() === 'GET'
      ? r.fulfill({ json: [bike('b1', 'Tarmac SL7', 'Road'), bike('h1', 'Kask helmet', 'Helmet'), bike('b9', 'Old Allez', 'Road', { retired_on: '2025-01-01' })] })
      : r.fallback())
    await page.route(`${SUPABASE}/rest/v1/components**`, r => r.request().method() === 'GET'
      ? r.fulfill({ json: [comp('c1', 'b1', 'Chain', 2300, 2500), comp('c2', 'b1', 'Rear tyre', 2600, 2500)] })
      : r.fallback())
    await page.goto('/equipment')
    await expect(page.getByTestId('garage-summary')).toHaveText('1 bike · 1 piece of equipment · 2 parts need attention')
    // CIQ-268: the header's numbers, the health ring and each bike's strip of parts.
    const hero = page.getByTestId('garage-hero')
    await expect(hero.getByText('Parts', { exact: true })).toBeVisible()
    await expect(hero.getByRole('img', { name: '0% of parts in good shape' })).toBeVisible()
    await expect(page.locator('#bike-b1').getByRole('img', { name: 'Chain: Overdue, Rear tyre: Overdue' })).toBeVisible()
    const headings = await page.getByRole('heading', { level: 2 }).allInnerTexts()
    expect(headings.map(h => h.replace(/\s*\d+$/, ''))).toEqual(['Bikes', 'Equipment', 'Parts & builds', 'Did that upgrade make me faster?', 'Maintenance help'])

    const card = page.locator('#bike-b1')
    await expect(card.getByRole('button', { name: /Tarmac SL7/ })).toHaveAttribute('aria-expanded', 'false')
    if ((page.viewportSize()?.width ?? 0) >= 768) await expect(card.getByTestId('most-worn')).toContainText('Rear tyre 100%')
    await expect(card.getByText('2 need attention')).toBeVisible()
    await expect(page.getByText('Old Allez · retired Jan 2025')).toBeHidden()
    await page.getByText('Retired (1)').click()
    await expect(page.getByText('Old Allez · retired Jan 2025')).toBeVisible()

    await card.getByRole('button', { name: /Tarmac SL7/ }).click()
    await expect(card.getByRole('tab', { name: 'Wear' })).toHaveAttribute('aria-selected', 'true')
    await expect(card.getByText('Rear tyre', { exact: true })).toBeVisible()
    await expect(card.getByRole('button', { name: /Retire this bike/ })).toHaveCount(0)
    await card.getByRole('tab', { name: 'Fit' }).click()
    await expect(card.getByText('No fit recorded yet.')).toBeVisible()
    await card.getByRole('tab', { name: 'Details' }).click()
    await expect(card.getByText('Odometer (km)')).toBeVisible()
    await card.getByRole('button', { name: 'Retire this bike' }).click()
    await expect(card.getByText('Retire Tarmac SL7? Its history stays and you can restore it.')).toBeVisible()
    await card.getByRole('button', { name: 'Keep it' }).click()
    await expect(card.getByRole('button', { name: 'Retire this bike' })).toBeVisible()
  })

  // CIQ-294: the feed is home; riders and the scoreboard open from it.
  test('Social header and empty states', async ({ page }) => {
    await page.goto('/social')
    await expect(page.getByRole('heading', { level: 1, name: 'Social' })).toBeVisible()
    await expect(page.getByTestId('social-hint')).toHaveText('Rides, events and deals from you and the riders you follow.')
    // CIQ-296: the navy header carries the counts; follow requests are counted once, in the rail (CIQ-310).
    await expect(page.getByTestId('social-hero').getByText('Coming up')).toBeVisible()
    await expect(page.getByTestId('social-hero').getByText('To answer')).toBeVisible()
    await expect(page.getByTestId('social-hero').getByText('Requests')).toHaveCount(0)
    await expect(page.getByRole('tab')).toHaveText(['Feed', 'My profile'])
    const more = page.getByRole('navigation', { name: 'More in Social' })
    // CIQ-318: no groups.
    await expect(more.getByRole('button')).toHaveText(['Find events', 'Riders', 'Scoreboard'])
    await more.getByRole('button', { name: 'Riders' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Your follow link' })).toBeVisible()
    // CIQ-310: a sub-page's header is slim, with no counts.
    await expect(page.getByTestId('social-hero')).toHaveCount(0)
    await page.getByRole('button', { name: 'Back to the feed' }).click()
    await more.getByRole('button', { name: 'Scoreboard' }).click()
    await expect(page.getByTestId('scoreboard-empty').getByRole('heading', { name: 'No points yet' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to the feed' }).click()
    await page.getByRole('tab', { name: 'My profile' }).click()
    // CIQ-319 / CIQ-317: points and followers on My profile.
    await expect(page.getByRole('region', { name: 'Your scoreboard' })).toContainText('No points this season')
    await expect(page.getByRole('region', { name: 'Followers and following' })).toContainText('You aren’t following anyone yet.')
    await expect(page.getByRole('region', { name: 'Your events' })).toContainText('No events yet')
    await expect(page.getByRole('region', { name: 'Your deals' })).toContainText('No deals yet')
    // CIQ-312: an empty card's next step opens that post's form in the feed.
    await expect(page.getByRole('button', { name: 'Edit profile' })).toBeVisible()
    await page.getByRole('region', { name: 'Your deals' }).getByRole('button', { name: 'Share a deal' }).click()
    await expect(page.getByRole('tab', { name: 'Feed' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('region', { name: 'Share a deal' })).toBeVisible()
  })

  // CIQ-317: the other beta testers are suggested, and can be followed from the feed.
  test('Social: riders to follow', async ({ page }) => {
    await page.route(`${SUPABASE}/rest/v1/rpc/beta_riders`, r => r.fulfill({ json: [
      { user_id: '66666666-6666-4666-8666-666666666666', first_name: 'Jo', last_initial: 'T', avatar_url: null },
    ] }))
    await page.goto('/social')
    const card = page.getByRole('region', { name: 'Riders to follow' })
    await expect(card.getByText('Jo T.')).toBeVisible()
    await expect(card.getByText('Beta tester')).toBeVisible()
    const asked = page.waitForRequest(`${SUPABASE}/rest/v1/rpc/follow_rider`)
    await card.getByRole('button', { name: 'Follow Jo T.' }).click()
    expect((await asked).postDataJSON()).toMatchObject({ target: '66666666-6666-4666-8666-666666666666' })
  })

  // CIQ-315: a follow request that arrives while the app is open shows on Social by itself.
  test('Social: a follow request arrives', async ({ page }) => {
    let rows = []
    await page.route(`${SUPABASE}/rest/v1/rpc/follows_list`, r => r.fulfill({ json: rows }))
    await page.goto('/social')
    await expect(page.getByRole('region', { name: 'Riders to follow' }).first()).toBeAttached()
    await expect(page.getByTestId('nav-social-waiting')).toHaveCount(0)
    rows = [{ user_id: '22222222-2222-4222-8222-222222222222', first_name: 'Alex', last_initial: 'R', avatar_url: null, following: null, follower: 'pending', blocked: false, since: '2026-12-01T00:00:00Z' }]
    // The next check: here the tab coming back into view, without waiting for the timer.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(page.getByTestId('nav-social-waiting')).toHaveText('1')
    await expect(page.getByRole('link', { name: 'Social, 1 follow request' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Follow requests' })).toContainText('1 follow request')
  })

  // CIQ-125: the feed shows shared rides with their route; kudos, comments and Ride sharing.
  test('Social', async ({ page }) => {
    await page.goto('/social')
    await expect(page.getByRole('tab', { name: 'Feed' })).toHaveAttribute('aria-selected', 'true')
    const ride = page.getByRole('article', { name: 'Alex R.: Canyon loop' })
    await ride.scrollIntoViewIfNeeded()
    await expect(ride.getByTestId('route-map')).toHaveAttribute('data-ready', 'true')
    await expect(page.getByRole('group', { name: 'Which rides' })).toHaveCount(0)
    await ride.getByRole('button', { name: /Kudos/ }).click()
    await expect(ride.getByRole('button', { name: /Kudos 3/ })).toHaveAttribute('aria-pressed', 'true')
    await ride.getByRole('button', { name: /Comments/ }).click()
    await expect(ride.getByText('Big day out')).toBeVisible()
    // CIQ-311: ride sharing is a setting in the rail, said in words, not one of the posts.
    await expect(page.locator('[data-testid="sharing-state"]:visible')).toHaveText('Only you see your rides')
    await page.getByRole('button', { name: 'Change who sees your rides' }).click()
    await expect(page.getByRole('radio', { name: /Only me/ })).toBeChecked()
    await expect(page.getByRole('group', { name: 'Hide near your start and finish' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(ride).toBeVisible()
  })

  // CIQ-248: a ride opens from the feed; moving through it shows each value at that point.
  test('Social: a ride', async ({ page }) => {
    await page.goto('/social')
    await page.getByRole('article', { name: 'Alex R.: Canyon loop' }).getByRole('link', { name: 'Canyon loop' }).click()
    await expect(page).toHaveURL(/social\?ride=/)
    const ride = page.getByRole('article', { name: 'Alex R.: Canyon loop' })
    await expect(ride.getByText('Norm. power')).toBeVisible()
    await expect(ride.getByRole('img', { name: /Elevation/ })).toBeVisible()
    await expect(ride.getByRole('img', { name: /Power/ })).toBeVisible()
    await expect(ride.getByRole('img', { name: /Heart rate/ })).toHaveCount(0)
    await expect(ride.getByText(/start and finish is hidden/)).toBeVisible()
    // CIQ-333: the charts say how to use them and show a value before the first touch.
    await expect(ride.getByText('Slide to see each value')).toBeVisible()
    await ride.getByRole('slider', { name: 'Move through the ride' }).fill('50')
    await expect(ride.getByText(/^At .* (mi|km)$/)).toBeVisible()
    await expect(ride.getByRole('heading', { name: 'Best efforts' })).toBeVisible()
    await expect(ride.getByRole('heading', { name: /Kudos and comments/ })).toBeVisible()
    await expect(ride.getByText('Big day out')).toBeVisible()
    await page.getByRole('button', { name: 'Back to the feed' }).click()
    await expect(page.getByRole('tab', { name: 'Feed' })).toHaveAttribute('aria-selected', 'true')
  })

  // CIQ-251: the poster of a group ride sees its route and marks a segment that scores.
  test('Social: a group ride and its segments', async ({ page }) => {
    // Due north, up for 2 km, then down.
    const points = Array.from({ length: 41 }, (_, i) => ({ lat: 40 + i * 0.001, lon: -111, ele: i <= 20 ? 1500 + i * 5 : 1600 - (i - 20) * 10 }))
    const route = routeFromPoints(points)
    const segment = { id: 's1', user_id: ME, name: 'The wall', start_m: 400, end_m: 1600, line: route.line, grade: 4.5 }
    const serve = (table, rows) => page.route(`${SUPABASE}/rest/v1/${table}?**`, r => (r.request().method() === 'GET' ? r.fulfill({ json: rows }) : r.fallback()))
    await serveEvents(page, [{ id: 'e1', group_id: null, user_id: ME, title: 'Saturday hills', kind: 'ride', starts_at: new Date(Date.now() + 2 * 86400e3).toISOString(),
      // Posted a day ago: the feed shows events posted in the last 30 days.
      location: null, details: null, url: null, created_at: new Date(Date.now() - 86400e3).toISOString(), route_id: 'r1', group_event_segments: [{ segment_id: 's1' }] }])
    await serve('group_routes', [{ id: 'r1', group_id: null, user_id: ME, name: 'Canyon loop', line: route.line, elevations: route.elevations,
      length_m: route.lengthM, climb_m: route.climbM, created_at: '2026-12-01T00:00:00Z', group_segments: [segment] }])

    await page.goto('/social')
    await page.getByRole('button', { name: 'Route · 1 scoring segment' }).click()
    await expect(page.getByRole('list', { name: 'Scoring segments' }).getByText('The wall')).toBeVisible()
    await page.getByRole('button', { name: 'New segment' }).click()
    await page.getByLabel('Segment name').fill('The drop')
    await page.getByRole('slider', { name: 'Start' }).fill('2500')
    await page.getByRole('slider', { name: 'Finish' }).fill('3500')
    await expect(page.getByText(/goes downhill/)).toBeVisible()
    await page.getByRole('slider', { name: 'Start' }).fill('200')
    await page.getByRole('slider', { name: 'Finish' }).fill('1800')
    await expect(page.getByText(/goes downhill/)).toHaveCount(0)
    // CIQ-262: the segment isn't saved until it's confirmed safe.
    await page.getByRole('button', { name: 'Save segment' }).click()
    await expect(page.getByText('Tick that this stretch is safe to ride hard.')).toBeVisible()
    await page.getByRole('checkbox', { name: /Nobody has to run a light/ }).check()
    await page.getByRole('button', { name: 'Save segment' }).click()
    await expect(page.getByRole('button', { name: 'New segment' })).toBeVisible()
  })

  test('Social: the scoreboard', async ({ page }) => {
    const serve = (table, rows) => page.route(`${SUPABASE}/rest/v1/${table}?**`, r => (r.request().method() === 'GET' ? r.fulfill({ json: rows }) : r.fallback()))
    await page.route(`${SUPABASE}/rest/v1/rpc/scoreboard_riders`, r => r.fulfill({ json: [{ user_id: ME }, { user_id: 'u2' }] }))
    await page.route(`${SUPABASE}/rest/v1/rpc/event_riders`, r => r.fulfill({ json: [
      { user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null },
      { user_id: 'u2', first_name: 'Sam', last_initial: 'K', avatar_url: null }] }))
    await serveEvents(page, [{ id: 'e1', group_id: null, user_id: ME, title: 'Saturday hills', starts_at: new Date(Date.now() - 5 * 86400e3).toISOString(),
      group_event_segments: [{ segment_id: 's1', voided: false }] }])
    await serve('group_ride_times', [{ event_id: 'e1', segment_id: 's1', user_id: ME, elapsed_s: '247.3' }, { event_id: 'e1', segment_id: 's1', user_id: 'u2', elapsed_s: '251.0' }])

    await page.goto('/social')
    await page.getByRole('navigation', { name: 'More in Social' }).getByRole('button', { name: 'Scoreboard' }).click()
    await page.getByLabel('Season').selectOption('all')
    const board = page.getByRole('region', { name: 'Scoreboard', exact: true })
    await board.getByRole('button', { name: /You/ }).click()
    await expect(board.getByText('Saturday hills')).toBeVisible()
    await expect(board.getByRole('button', { name: /Sam K/ })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Show me on the scoreboard/ })).not.toBeChecked()

    // CIQ-319: the same points on My profile, with the ride they came from.
    await page.getByRole('button', { name: 'Back to the feed' }).click()
    await page.getByRole('tab', { name: 'My profile' }).click()
    const mine = page.getByTestId('profile-scoreboard')
    await mine.getByRole('button', { name: 'All time' }).click()
    await expect(mine.getByRole('list', { name: 'Where your points came from' })).toContainText('Saturday hills')
    await expect(mine.getByText('Best finish: 1st')).toBeVisible()
  })

  test('Social: a finished group ride and its results', async ({ page }) => {
    const route = routeFromPoints(Array.from({ length: 21 }, (_, i) => ({ lat: 40 + i * 0.001, lon: -111, ele: 1500 + i * 5 })))
    const serve = (table, rows) => page.route(`${SUPABASE}/rest/v1/${table}?**`, r => (r.request().method() === 'GET' ? r.fulfill({ json: rows }) : r.fallback()))
    await serveEvents(page, [{ id: 'e1', group_id: null, user_id: ME, title: 'Saturday hills', kind: 'ride', starts_at: new Date(Date.now() - 86400e3).toISOString(),
      location: null, details: null, url: null, created_at: new Date().toISOString(), route_id: 'r1', group_event_segments: [{ segment_id: 's1', voided: false }] }])
    await page.route(`${SUPABASE}/rest/v1/rpc/event_riders`, r => r.fulfill({ json: [
      { user_id: ME, first_name: 'Test', last_initial: 'R', avatar_url: null },
      { user_id: 'u2', first_name: 'Sam', last_initial: 'K', avatar_url: null }] }))
    await serve('group_routes', [{ id: 'r1', group_id: null, user_id: ME, name: 'Canyon loop', line: route.line, elevations: route.elevations,
      length_m: route.lengthM, climb_m: route.climbM, created_at: '2026-12-01T00:00:00Z',
      group_segments: [{ id: 's1', user_id: ME, name: 'The wall', start_m: 400, end_m: 1600, line: route.line, grade: 4.5 }] }])
    await serve('group_ride_times', [{ event_id: 'e1', segment_id: 's1', user_id: ME, elapsed_s: '247.3' }, { event_id: 'e1', segment_id: 's1', user_id: 'u2', elapsed_s: '251.0' }])
    await page.route('**/api/group-rides/e1/times', r => r.fulfill({ json: { timed: 1, of: 1 } }))

    await page.goto('/social')
    await page.getByRole('button', { name: 'Results', exact: true }).click()
    const standings = page.getByRole('table', { name: 'Standings' })
    await expect(standings.getByRole('row').nth(1)).toContainText('You')
    await expect(standings.getByRole('row').nth(1)).toContainText('+10')
    await expect(page.getByRole('list', { name: 'Times on The wall' }).getByText('4:07.3')).toBeVisible()
    // CIQ-262: the finish bonus, the safety line, and the organiser can take a time out.
    await expect(standings.getByRole('row').nth(1)).toContainText('1 for every segment')
    await expect(page.getByText(/Obey traffic laws/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Remove Sam K.’s time on The wall' })).toBeVisible()
    await page.getByLabel('Your ride file').setInputFiles({ name: 'ride.fit', mimeType: 'application/octet-stream', buffer: Buffer.from('ride') })
    await expect(page.getByText('Timed on 1 of 1 segment.')).toBeVisible()
  })

  // CIQ-317: a rider's link offers to ask to follow them, with requests to approve below.
  test('Social: riders', async ({ page }) => {
    await page.goto('/social?friend=3f9a0c21b7d4')
    await expect(page.getByRole('heading', { level: 2, name: 'Riders' }).first()).toBeVisible()
    const link = page.getByRole('region', { name: 'Follow link', exact: true })
    await link.getByRole('button', { name: 'Send request' }).click()
    await expect(link.getByText(/Request sent to Sam K\./)).toBeVisible()
    await expect(page.getByRole('region', { name: 'Follow requests' }).getByRole('button', { name: 'Approve' })).toBeVisible()
    // CIQ-313: Block is not a button beside Approve: it waits in a More menu and still asks first.
    const requests = page.getByRole('region', { name: 'Follow requests' })
    await expect(requests.getByRole('button', { name: 'Block' })).toHaveCount(0)
    await requests.getByRole('button', { name: /^More for/ }).click()
    await expect(requests.getByRole('menuitem', { name: 'Block…' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Follow link' })).toHaveValue(/social\?friend=3f9a0c21b7d4/)
  })

  test('Settings', async ({ page }) => {
    await page.goto('/athlete?settings=connections')
    await expect(page.getByText('Garmin Connect').first()).toBeVisible()
    for (const title of ['Bike computers', 'Indoor platforms', 'Wearables', 'Calendars', 'Extras']) {
      await expect(page.getByRole('region', { name: title })).toBeVisible()
    }
    await expect(page.getByText('Your data').first()).toBeVisible()
    // CIQ-160: what's left of the AI allowance, with the coach off too.
    const allowance = page.getByRole('region', { name: 'Your AI allowance' })
    await expect(allowance.getByText('100 of 100 questions left this month')).toBeVisible()
    await expect(allowance.getByText('2 of 2 AI plans left this season')).toBeVisible()
    // The trainer and sensors live in the ride view (CIQ-199), not Settings.
    await expect(page.getByRole('region', { name: 'Trainer and sensors' })).toHaveCount(0)
    // CIQ-91: the weekly parts email, off until turned on.
    const digest = page.getByRole('region', { name: 'Emails' }).getByRole('switch', { name: 'Weekly parts email' })
    await expect(digest).toHaveAttribute('aria-checked', 'false')
    await digest.click()
    await expect(digest).toHaveAttribute('aria-checked', 'true')
  })

  // The link in the parts email opens Settings at that card.
  // CIQ-287: changing the password asks for the current one.
  test('Settings: change password', async ({ page }) => {
    await page.goto('/athlete?settings=password')
    const card = page.getByRole('region', { name: 'Password' })
    await card.getByRole('button', { name: 'Change password' }).click()
    await expect(card.getByLabel('Current password')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Save new password' })).toBeDisabled()
  })

  test('Settings: the parts email link', async ({ page }) => {
    await page.goto('/athlete?settings=email')
    await expect(page.getByRole('region', { name: 'Emails' })).toBeInViewport()
  })

  // CIQ-198 / CIQ-199: Ride it on today's choices opens the ride view: connect the simulated
  // trainer (VITE_BLE_SIM) first, then ride with live numbers and ERG; a drop pauses the workout
  // until the trainer reconnects; ending shows the summary.
  test('Ride it: connect, ride, end', async ({ page }) => {
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await expect(view.getByText('1. Connect your devices')).toBeVisible()
    await expect(view.getByRole('button', { name: 'Start ride' })).toBeDisabled()

    const trainer = view.getByRole('listitem', { name: 'Smart trainer' })
    await trainer.getByRole('button', { name: 'Connect' }).click()
    await expect(trainer.getByText('CadenceIQ Sim Trainer')).toBeVisible()
    await expect(trainer.getByText('rpm')).toBeVisible()
    const hr = view.getByRole('listitem', { name: 'Heart-rate strap' })
    await hr.getByRole('button', { name: 'Connect' }).click()
    await expect(hr.getByText('bpm')).toBeVisible()

    // CIQ-226: fuel reminders on or off, and grams an hour (suggested for an hour's easy ride: 30).
    await expect(view.getByLabel('Carbs')).toHaveValue('30')
    await expect(view.getByText(/A reminder every 20 minutes of riding, about 10 g each/)).toBeVisible()
    await view.getByRole('switch', { name: 'Fuel reminders' }).click()
    await expect(view.getByLabel('Carbs')).toHaveCount(0)
    await expect(view.getByRole('img', { name: 'CadenceIQ' })).toBeVisible()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText(/^Step 1 of \d+/)).toBeVisible()
    await expect(view.getByText('Target (ERG)')).toBeVisible()
    await expect(view.getByRole('region', { name: 'Fuel' })).toHaveCount(0)
    await expect(view.getByRole('img', { name: 'CadenceIQ' }).locator('visible=true')).toBeVisible()
    await expect(view.getByText('0:02').first()).toBeVisible({ timeout: 5000 })
    // CIQ-211: live power and heart rate in the rider's zones, with time in each.
    await expect(view.getByRole('img', { name: /^Power zone: Z\d/ })).toBeVisible()
    await expect(view.getByRole('img', { name: /^Heart rate zone: Z\d/ })).toBeVisible()
    // ERG: the simulated trainer follows the target.
    const target = await view.getByText('Target (ERG)').locator('..').locator('.data-value').innerText()
    const watts = parseInt(target, 10)
    const power = view.getByText('Power · 3 s', { exact: true }).locator('..').locator('.data-value').first()
    await expect.poll(async () => parseInt(await power.innerText(), 10)).toBeGreaterThanOrEqual(watts)
    expect(parseInt(await power.innerText(), 10)).toBeLessThanOrEqual(watts + 10)
    // Speed and distance worked out from the power (CIQ-273): both grow as the ride goes.
    const stat = name => view.getByText(name, { exact: true }).locator('..').locator('dd')
    await expect.poll(async () => parseFloat(await stat('Speed').innerText())).toBeGreaterThan(5)
    await expect.poll(async () => parseFloat(await stat('Distance').innerText())).toBeGreaterThan(0)
    await expect(stat('Avg speed')).toContainText(/(mph|km\/h)/)

    // A trainer that won't hand over control says so, and ERG picks up again once it does.
    await page.evaluate(() => window.__ciqBleSim.refuse(true))
    await page.evaluate(() => window.__ciqBleSim.drop('trainer'))
    await expect(view.getByText(/isn't taking ERG/)).toBeVisible({ timeout: 10000 })
    await page.evaluate(() => window.__ciqBleSim.refuse(false))
    await expect(view.getByText(/isn't taking ERG/)).toHaveCount(0, { timeout: 10000 })

    // 0 W: the interval waits until the pedals turn again.
    await page.evaluate(() => window.__ciqBleSim.coast(true))
    await expect(view.getByText('Paused at 0 W', { exact: false })).toBeVisible({ timeout: 5000 })
    const timeTile = view.getByText('Time', { exact: true }).locator('..').locator('.data-value')
    const held = await timeTile.innerText()
    await page.waitForTimeout(2500)
    await expect(timeTile).toHaveText(held)
    await page.evaluate(() => window.__ciqBleSim.coast(false))
    await expect(view.getByText('Paused at 0 W', { exact: false })).toHaveCount(0, { timeout: 5000 })
    await expect(timeTile).not.toHaveText(held, { timeout: 5000 })

    await page.evaluate(() => window.__ciqBleSim.drop('trainer'))
    await expect(view.getByText('Lost the trainer, so the workout is paused.', { exact: false })).toBeVisible()
    await expect(view.getByText('Lost the trainer', { exact: false })).toHaveCount(0, { timeout: 5000 })

    await view.getByRole('button', { name: 'Pause' }).click()
    await expect(view.getByRole('button', { name: 'Resume' })).toBeVisible()
    await view.getByRole('button', { name: 'Back a step' }).click()
    await expect(view.getByText('Time', { exact: true }).locator('..').locator('.data-value')).toHaveText('0:00')
    await view.getByRole('button', { name: 'Harder' }).click()
    await expect(view.getByTitle('Intensity')).toHaveText('105%')
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText('Ride done')).toBeVisible()
    await expect(view.getByText('Avg heart rate')).toBeVisible()
    await expect(view.getByText('Distance', { exact: true })).toBeVisible()
    await expect(view.getByTestId('confetti')).toHaveCount(0) // under a minute
    await view.getByRole('button', { name: 'Close' }).click()
    await expect(view).toHaveCount(0)
  })

  // CIQ-226: 20 minutes in, a reminder says how many grams to take; the bottle shows the grams the
  // rider should be at. Nothing to log. The ride ends with confetti (CIQ-230).
  test('Ride it: time to eat and the fuel bottle', async ({ page }) => {
    test.setTimeout(120000) // 20 minutes of riding, fast-forwarded 10 s at a time
    await page.clock.install()
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await view.getByRole('button', { name: '60 g an hour' }).click()
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByRole('alert')).toHaveCount(0)
    await expect(view.getByRole('region', { name: 'Fuel' })).toContainText('Next 20 g in')
    for (let i = 0; i < 122; i++) await page.clock.runFor(10000)
    await expect(view.getByRole('alert')).toContainText('Time to eat: 20 g of carbs')
    await view.getByRole('button', { name: 'Got it' }).click()
    await expect(view.getByRole('alert')).toHaveCount(0)
    await expect(view.getByRole('img', { name: 'Fuel bottle: 20 g by now' })).toBeVisible()
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText('Ride done')).toBeVisible()
    await expect(view.getByTestId('confetti')).toBeAttached()
  })

  // CIQ-217: a lab test switched on for rides suggests the carbs and marks LT1 / LT2 on the zones.
  test('Ride it: my lab test suggests the fuel', async ({ page }) => {
    await page.route(`${SUPABASE}/rest/v1/lab_tests**`, r => r.request().method() === 'GET'
      ? r.fulfill({ json: [{ id: 'lab1', kind: 'lactate', source: 'lab', test_date: '2026-12-01', name: 'Lactate step test', lab: null,
        results: { lt1Watts: 150, lt1Hr: 135, lt2Watts: 230, lt2Hr: 165 }, notes: null, report_path: null, report_name: null, use_in_rides: true, created_at: '2026-12-01' }] })
      : r.fallback())
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await expect(view.getByText(/Your lab test \(2026-12-01\): LT1 150 W · 135 bpm, LT2 230 W · 165 bpm\./)).toBeVisible()
    await expect(view.getByText(/From your lab test: about \d+ g an hour for this workout/)).toBeVisible()
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText('LT1 150 W · LT2 230 W', { exact: false })).toBeVisible()
  })

  // CIQ-227: the menu while riding: add and disconnect devices, change the workout.
  test('Ride it: the menu changes devices and the workout', async ({ page }) => {
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride', exact: true })
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    const steps = async () => Number((await view.getByText(/^Step 1 of \d+/).innerText()).match(/of (\d+)/)[1])
    await expect(view.getByText(/^Step 1 of \d+/)).toBeVisible()
    const before = await steps()
    await view.getByRole('button', { name: 'Menu' }).click()
    const menu = view.getByRole('dialog', { name: 'Ride menu' })
    await menu.getByRole('listitem', { name: 'Heart-rate strap' }).getByRole('button', { name: 'Connect' }).click()
    await expect(menu.getByText('CadenceIQ Sim HR')).toBeVisible()
    // Without the trainer the ride carries on with the strap; with nothing it pauses and says so.
    await menu.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Disconnect' }).click()
    await expect(view.getByText('Lost the trainer', { exact: false })).toHaveCount(0)
    await menu.getByRole('listitem', { name: 'Heart-rate strap' }).getByRole('button', { name: 'Disconnect' }).click()
    await expect(view.getByText('No device is connected, so the ride is paused.', { exact: false })).toBeVisible()
    await menu.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: /^Connect/ }).click()
    await expect(view.getByText('No device is connected', { exact: false })).toHaveCount(0, { timeout: 10000 })

    await menu.getByRole('tab', { name: 'Workout' }).click()
    const first = menu.getByRole('listitem', { name: 'Step 1', exact: true })
    await expect(first).toContainText('riding now')
    await expect(first.getByRole('button', { name: 'Step 1: remove' })).toBeDisabled()
    await first.getByRole('button', { name: 'Step 1 length: more' }).click()
    await expect(menu.getByText('(+1 min)', { exact: false })).toBeVisible()
    await menu.getByRole('button', { name: 'Add at the end' }).click()
    await expect(menu.getByText('(+6 min)', { exact: false })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    expect(await steps()).toBe(before + 1)
  })

  // CIQ-229: four views of the same ride; the choice is remembered on this browser.
  test('Ride it: switch between views', async ({ page }) => {
    await planToday(page)
    await page.goto('/athlete')
    const open = async () => {
      await page.getByRole('button', { name: 'Ride it' }).first().click()
      const view = page.getByRole('dialog', { name: 'Ride' })
      const connect = view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect', exact: true })
      if (await connect.isVisible()) await connect.click()
      await view.getByRole('button', { name: 'Start ride' }).click()
      return view
    }
    let view = await open()
    await view.getByRole('button', { name: 'Interval', exact: true }).click()
    await expect(view.getByRole('img', { name: /left$/ })).toBeVisible()
    await expect(view.getByRole('img', { name: /^Against target: On target/ })).toBeVisible({ timeout: 10000 })
    await view.getByRole('button', { name: 'You vs plan' }).click()
    await expect(view.getByRole('img', { name: 'Your power over the plan' })).toBeVisible()
    await view.getByRole('button', { name: 'Whole ride' }).click()
    await expect(view.getByText('Work against plan')).toBeVisible()
    await page.keyboard.press('4')
    await expect(view.getByRole('img', { name: /^Terrain of the workout\. (Ahead of|Behind) the plan/ })).toBeVisible()
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await view.getByRole('button', { name: 'Close' }).click()
    view = await open()
    await expect(view.getByRole('button', { name: 'Terrain' })).toHaveAttribute('aria-pressed', 'true')
  })

  // CIQ-228: a ride without a workout: laps, held watts, no end; saved with its laps' time.
  test('Free ride', async ({ page }) => {
    await page.clock.install()
    await planToday(page)
    await page.goto('/athlete')
    await expect(page.getByRole('button', { name: 'Ride it' }).first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Free ride' })).toHaveCount(0) // the calendar only
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByRole('button', { name: 'Free ride' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await expect(view.getByText('No workout and no end time.', { exact: false })).toBeVisible()
    // CIQ-231: in without a trainer; connect from the menu once there.
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText('No device is connected yet.', { exact: false })).toBeVisible()
    await view.getByRole('button', { name: 'Connect one' }).click()
    const menu = view.getByRole('dialog', { name: 'Ride menu' })
    await menu.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await expect(menu.getByRole('listitem', { name: 'Smart trainer' }).getByText('rpm')).toBeVisible()
    await page.keyboard.press('Escape')
    for (let i = 0; i < 40; i++) await page.clock.runFor(1000)
    await view.getByRole('group', { name: 'Trainer mode' }).getByRole('button', { name: 'ERG' }).click()
    await view.getByRole('button', { name: 'Hold more' }).click()
    await expect(view.getByText('Target (ERG)')).toBeVisible()
    await view.getByRole('button', { name: 'Lap', exact: true }).last().click()
    for (let i = 0; i < 30; i++) await page.clock.runFor(1000)
    for (const [name, img] of [['Lap', /^Lap 2/], ['Power', 'Your power'], ['Terrain', 'Terrain from your power']]) {
      await view.getByRole('group', { name: 'View' }).getByRole('button', { name }).click()
      await expect(view.getByRole('img', { name: img, exact: true })).toBeVisible()
      if (name === 'Lap') await expect(view.getByRole('table', { name: 'Laps' })).toContainText('Lap 1')
    }
    const saved = page.waitForRequest(r => r.url().includes('/rest/v1/activities') && r.method() === 'POST')
    await view.getByRole('button', { name: 'End ride' }).last().click()
    const row = JSON.parse((await saved).postData())
    expect(row).toMatchObject({ source: 'cadenceiq', name: 'Free ride', trainer: true })
    await expect(view.getByTestId('confetti')).toBeAttached()
  })

  // CIQ-202: a free ride on a gradient (speed at the rider's weight), a resistance level or ERG, each
  // with − / +; the trainer asks to be calibrated and runs its spin-down steps; power match with a meter.
  test('Free ride: gradient, resistance, ERG and calibration', async ({ page }) => {
    await page.clock.install()
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByRole('button', { name: 'Free ride' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    const trainer = view.getByRole('listitem', { name: 'Smart trainer' })
    await trainer.getByRole('button', { name: 'Connect' }).click()
    await expect(trainer.getByRole('region', { name: 'Calibration' })).toContainText('keeps the trainer\'s power accurate')
    await view.getByRole('listitem', { name: 'Power meter' }).getByRole('button', { name: 'Connect' }).click()
    await expect(view.getByRole('region', { name: 'Power match' })).toContainText('ERG follows your power meter')
    await view.getByRole('button', { name: 'Start ride' }).click()
    for (let i = 0; i < 5; i++) await page.clock.runFor(1000)
    const sim = () => page.evaluate(() => window.__ciqBleSim.trainer())
    const modes = view.getByRole('group', { name: 'Trainer mode' })

    await modes.getByRole('button', { name: 'Gradient' }).click()
    for (let i = 0; i < 4; i++) await view.getByRole('button', { name: 'Steeper' }).click()
    await expect(view.getByTitle('Gradient')).toContainText('+2.0%')
    await expect.poll(sim).toMatchObject({ mode: 'gradient', grade: 2 })

    await modes.getByRole('button', { name: 'Resistance' }).click()
    await view.getByRole('button', { name: 'More resistance' }).click()
    await expect(view.getByTitle(/^Resistance/)).toHaveText('35%')
    await expect.poll(sim).toMatchObject({ mode: 'resistance', level: 8.9 })

    await modes.getByRole('button', { name: 'Free' }).click()
    await expect.poll(sim).toMatchObject({ mode: 'gradient', grade: 0 }) // let go: a flat road
    await modes.getByRole('button', { name: 'ERG' }).click()
    await expect(modes.getByRole('button', { name: 'ERG' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await sim()).mode).toBe('erg')

    // The trainer asks; the rider calibrates from the menu and follows its steps.
    await page.evaluate(() => window.__ciqBleSim.askCalibration())
    await expect(view.getByText('Your trainer asks to be calibrated.')).toBeVisible()
    await view.getByRole('button', { name: 'Calibrate', exact: true }).click()
    const menu = view.getByRole('dialog', { name: 'Ride menu' })
    const cal = menu.getByRole('region', { name: 'Calibration' })
    await cal.getByRole('button', { name: 'Calibrate now' }).click()
    await expect(cal.getByText(/^Pedal up to \d+(\.\d)?–\d+(\.\d)? (mph|km\/h) and/)).toBeVisible()
    await expect(cal.getByRole('listitem').filter({ hasText: 'Pedal up to speed' })).toHaveAttribute('aria-current', 'step')
    await page.clock.runFor(3100)
    await expect(cal.getByText(/^Stop pedaling now/)).toBeVisible()
    await page.clock.runFor(3100)
    await expect(cal.getByText(/^Calibrated\./)).toBeVisible()
    await cal.getByRole('button', { name: 'Close' }).click()
    await expect(cal.getByRole('button', { name: 'Calibrate' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect.poll(async () => (await sim()).mode, { timeout: 10000 }).toBe('erg') // ERG again after
    await view.getByRole('button', { name: 'End ride' }).last().click()
  })

  // CIQ-305: a free ride on a .gpx's climbs: the trainer gets the route's gradient as you ride.
  test('Free ride: a route from a .gpx', async ({ page }) => {
    await page.clock.install()
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByRole('button', { name: 'Free ride' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    const points = Array.from({ length: 101 }, (_, i) => `<trkpt lat="${45 + i * 20 / 111320}" lon="7"><ele>${100 + i}</ele></trkpt>`).join('')
    await view.getByLabel('Choose a .gpx').setInputFiles({ name: 'hill.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(`<gpx><trk><name>Test hill</name><trkseg>${points}</trkseg></trk></gpx>`) })
    await expect(view.getByRole('img', { name: 'Elevation of Test hill' })).toBeVisible()
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    for (let i = 0; i < 5; i++) await page.clock.runFor(1000)
    const route = view.getByRole('region', { name: 'Route' })
    await expect(route).toContainText('+5.0%')
    await expect(route).toContainText('climbing left')
    await expect.poll(() => page.evaluate(() => window.__ciqBleSim.trainer())).toMatchObject({ mode: 'gradient', grade: 5 })
    await expect(view.getByRole('button', { name: 'Steeper' })).toHaveCount(0)
  })

  // CIQ-203: the trainer test from a free ride's setup, its report and Send the report → Feedback.
  test('Trainer test: report and send it with Feedback', async ({ page }) => {
    await page.clock.install()
    await page.goto('/athlete')
    await page.getByRole('tab', { name: /^(Training & Racing )?Calendar$/ }).click()
    await page.getByRole('button', { name: 'Free ride' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await view.getByRole('button', { name: 'Trainer test' }).click()
    await expect(view.getByRole('heading', { name: 'Trainer test' })).toBeVisible()
    await expect(view.getByText(/^Sprints, a long steady block and a ramp/)).toBeVisible()
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    for (let i = 0; i < 20; i++) await page.clock.runFor(1000)
    await view.getByRole('button', { name: 'End ride' }).last().click()
    const report = view.getByRole('region', { name: 'Trainer test report' })
    await expect(report).toContainText('Sim Trainer')
    await expect(report).toContainText('Ramp: not ridden')
    await report.getByLabel('How did ERG feel?').fill('Smooth')
    await report.getByRole('button', { name: 'Send the report' }).click()
    const note = page.getByRole('textbox', { name: 'Your feedback' })
    // The screen picture runs on timers, which the installed clock holds: move it on until the form opens.
    for (let i = 0; i < 10; i++) await page.clock.runFor(500)
    await expect(note).toHaveValue(/^Trainer test \(CIQ-203\)\nTrainer: CadenceIQ Sim Trainer/)
    await expect(note).toHaveValue(/How ERG felt: Smooth$/)
  })

  // CIQ-202: a workout block ridden by feel: on a gradient, no ERG, the grade changed with − / +.
  test('Ride it: a block ridden by feel', async ({ page }) => {
    const d = new Date()
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    await page.route(`${SUPABASE}/rest/v1/workouts**`, route => (route.request().method() === 'GET'
      ? route.fulfill({ json: [{ id: 'feel1', date: today, kind: 'bike', name: 'Hills by feel', structure: { blocks: [{ id: 1, type: 'recovery', durationMin: 5, ftpPct: 55 }, { id: 2, type: 'hard', durationMin: 10, ftpPct: 85, feel: true }], totalMin: 15, tss: 15 } }] })
      : route.fallback()))
    await page.clock.install()
    await page.goto('/athlete')
    await expect(page.getByTestId('today-bar')).toContainText('Hills by feel')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await expect(view.getByText('Hills by feel')).toBeVisible()
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await expect(view.getByRole('listitem', { name: 'Smart trainer' }).getByText('rpm')).toBeVisible()
    await view.getByRole('button', { name: 'Start ride' }).click()
    const sim = () => page.evaluate(() => window.__ciqBleSim.trainer())
    await expect.poll(async () => (await sim()).mode).toBe('erg')
    await view.getByRole('button', { name: 'Skip step' }).click()
    await expect(view.getByText('By feel', { exact: true })).toBeVisible()
    await expect(view.getByRole('button', { name: /^ERG (on|off)$/ })).toHaveCount(0)
    await view.getByRole('button', { name: 'Steeper' }).click()
    await expect.poll(sim).toMatchObject({ mode: 'gradient', grade: 0.5 })
  })

  // CIQ-216: My Lab → Do a lactate step test: the protocol from FTP, the ride asks for each step's
  // reading in its last minute, End test and cool down from 4 mmol/L, then LT1 / LT2 and Save to My Lab.
  test('My Lab: a lactate step test in the ride view', async ({ page }) => {
    test.setTimeout(120000) // about 35 minutes of riding, fast-forwarded 10 s at a time
    const writes = []
    page.on('request', r => { if (r.url().includes('/rest/v1/lab_tests') && r.method() !== 'GET') writes.push(r.postDataJSON()) })
    await page.clock.install()
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await page.getByRole('tab', { name: 'My Lab' }).click()
    await page.getByRole('button', { name: 'Do a lactate step test' }).click()
    await expect(page.getByText(/4-minute steps from 130 W, 20 W harder each time, up to 290 W/)).toBeVisible()
    await page.getByRole('button', { name: 'Start the test' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await view.getByLabel('Resting lactate').fill('0.9')
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('listitem', { name: 'Heart-rate strap' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText('Lactate test: warm-up')).toBeVisible()
    const run = async n => { for (let i = 0; i < n; i++) await page.clock.runFor(10000) }
    await run(79)
    for (const [n, mmol] of [[1, '1.0'], [2, '1.0'], [3, '1.3'], [4, '1.9'], [5, '2.8'], [6, '4.2']]) {
      if (n > 1) await run(24)
      await expect(view.getByText(`Take your reading for step ${n}`)).toBeVisible()
      await view.getByLabel(/Take your reading/).fill(mmol)
      await view.getByRole('button', { name: 'Save', exact: true }).click()
    }
    await expect(view.getByLabel('Readings')).toContainText('210 W 2.8 (129 bpm) · 230 W 4.2')
    await view.getByRole('button', { name: 'End test and cool down' }).click()
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText('Your thresholds')).toBeVisible()
    await expect(view.getByRole('img', { name: /^Lactate curve: 130 W 1 mmol\/L/ })).toBeVisible()
    await view.getByRole('button', { name: 'Save to My Lab' }).click()
    await expect(view.getByText('Saved to My Lab.', { exact: false })).toBeVisible()
    const saved = writes.find(w => w?.kind === 'lactate')
    expect(saved).toMatchObject({ source: 'cadenceiq', name: 'Lactate step test' })
    expect(saved.results.lt1Watts).toBeGreaterThan(130)
    expect(saved.results.lt2Watts).toBeGreaterThan(saved.results.lt1Watts)
    expect(saved.results.steps).toHaveLength(6)
  })

  // CIQ-218: the critical power test: the easy parts skipped, the two efforts ridden without ERG
  // (the simulated rider pushes 400 W, then 300 W), CP and W′ at the end, saved to My Lab.
  test('My Lab: a critical power test in the ride view', async ({ page }) => {
    test.setTimeout(120000)
    const writes = []
    page.on('request', r => { if (r.url().includes('/rest/v1/lab_tests') && r.method() !== 'GET') writes.push(r.postDataJSON()) })
    await page.clock.install()
    await page.goto('/athlete')
    await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
    await page.getByRole('tab', { name: 'My Lab' }).click()
    await page.getByRole('button', { name: 'Do a critical power test' }).click()
    await expect(page.getByText(/3 minutes all out\. ERG goes off/)).toBeVisible()
    await page.getByRole('button', { name: 'Start the test' }).click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await view.getByRole('listitem', { name: 'Smart trainer' }).getByRole('button', { name: 'Connect' }).click()
    await expect(view.getByRole('listitem', { name: 'Smart trainer' }).getByText('rpm')).toBeVisible()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText(/Critical power test: 3 minutes all out in/)).toBeVisible()
    const run = async n => { for (let i = 0; i < n; i++) await page.clock.runFor(10000) }
    for (let i = 0; i < 3; i++) await view.getByRole('button', { name: 'Skip step' }).click()
    await page.evaluate(() => window.__ciqBleSim.push(400))
    await expect(view.getByText('Effort 1 of 2: 3 minutes all out.', { exact: false })).toBeVisible()
    await expect(view.getByText('All out', { exact: true })).toBeVisible()
    await run(19)
    await expect(view.getByText(/Critical power test: 12 minutes all out in/)).toBeVisible()
    await expect(view.getByLabel('Efforts')).toContainText(/3 min 40\d W/)
    await view.getByRole('button', { name: 'Skip step' }).click()
    await page.evaluate(() => window.__ciqBleSim.push(300))
    await expect(view.getByText('Effort 2 of 2: 12 minutes all out.', { exact: false })).toBeVisible()
    await run(73)
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText('Your critical power')).toBeVisible()
    await view.getByRole('button', { name: 'Save to My Lab' }).click()
    await expect(view.getByText('Saved to My Lab.')).toBeVisible()
    const saved = writes.find(w => w?.kind === 'cp')
    expect(saved).toMatchObject({ source: 'cadenceiq', name: 'Critical power test' })
    expect(saved.results.cpWatts).toBeGreaterThan(260)
    expect(saved.results.cpWatts).toBeLessThan(285)
    expect(saved.results.wPrimeKj).toBeGreaterThan(15)
    expect(saved.results.p3Watts).toBeGreaterThan(saved.results.p12Watts)
  })

  // CIQ-200: a ride over a minute is saved when it ends: its recording to the ride-samples bucket,
  // then the ride to activities (source cadenceiq); Download .fit gives the file. The page's clock
  // is fast-forwarded a second at a time, so the simulated trainer keeps sending.
  test('Ride it: the ride is saved and downloads as .fit', async ({ page }) => {
    await page.clock.install()
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    const trainer = view.getByRole('listitem', { name: 'Smart trainer' })
    await trainer.getByRole('button', { name: 'Connect' }).click()
    await expect(trainer.getByText('rpm')).toBeVisible()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await expect(view.getByText(/^Step 1 of \d+/)).toBeVisible()
    for (let i = 0; i < 65; i++) await page.clock.runFor(1000)
    await expect(view.getByText('Time', { exact: true }).locator('..').locator('.data-value')).toHaveText(/^1:0\d$/)

    const upload = page.waitForRequest(r => r.url().includes('/storage/v1/object/ride-samples/') && r.method() === 'POST')
    const saved = page.waitForRequest(r => r.url().includes('/rest/v1/activities') && r.method() === 'POST')
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await upload
    const row = JSON.parse((await saved).postData())
    expect(row).toMatchObject({ source: 'cadenceiq', trainer: true, sport: 'cycling', tss_estimated: false })
    expect(row.moving_time_s).toBeGreaterThanOrEqual(60)
    expect(row.samples_path).toMatch(new RegExp(`^${ME}/\\d+\\.json\\.gz$`))
    expect(row.raw.devices).toEqual(['CadenceIQ Sim Trainer'])
    await expect(view.getByText('Saved to your rides.', { exact: false })).toBeVisible()

    const download = page.waitForEvent('download')
    await view.getByRole('button', { name: 'Download .fit' }).click()
    expect((await download).suggestedFilename()).toMatch(/^cadenceiq-\d{4}-\d{2}-\d{2}-\d{4}-.+\.fit$/)
    await view.getByRole('button', { name: 'Close' }).click()
  })

  // CIQ-208: with Strava connected and allowed to add rides, the saved ride goes there by itself.
  test('Ride it: the saved ride goes to Strava', async ({ page }) => {
    await page.route('**/api/strava/status', route => route.fulfill({ json: { connected: true, name: 'Test Rider', canUpload: true } }))
    let sent = null
    await page.route('**/api/strava/upload/**', route => {
      const body = route.request().postDataBuffer()
      sent = { method: route.request().method(), url: route.request().url(), bytes: body?.length ?? 0, signature: body?.subarray(8, 12).toString() }
      return route.fulfill({ json: { state: 'sent', uploadId: '7', activityId: '12345' } })
    })
    await page.clock.install()
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    const trainer = view.getByRole('listitem', { name: 'Smart trainer' })
    await trainer.getByRole('button', { name: 'Connect' }).click()
    await expect(trainer.getByText('rpm')).toBeVisible()
    await view.getByRole('button', { name: 'Start ride' }).click()
    for (let i = 0; i < 65; i++) await page.clock.runFor(1000)
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText('On Strava.')).toBeVisible()
    expect(sent.method).toBe('POST')
    expect(sent.url).toMatch(/\/api\/strava\/upload\/\d{13}$/)
    expect(sent.signature).toBe('.FIT')
    expect(sent.bytes).toBeGreaterThan(500)
    await expect(view.getByRole('link', { name: 'View on Strava' })).toHaveAttribute('href', 'https://www.strava.com/activities/12345')
  })

  // CIQ-200: ended before a minute of pedaling, nothing is saved.
  test('Ride it: a ride under a minute is not saved', async ({ page }) => {
    await planToday(page)
    await page.goto('/athlete')
    await page.getByRole('button', { name: 'Ride it' }).first().click()
    const view = page.getByRole('dialog', { name: 'Ride' })
    await view.getByRole('listitem', { name: 'Heart-rate strap' }).getByRole('button', { name: 'Connect' }).click()
    await view.getByRole('button', { name: 'Start ride' }).click()
    await view.getByRole('button', { name: 'End ride' }).last().click()
    await expect(view.getByText("Rides under 1 minute of pedaling aren't saved.")).toBeVisible()
  })

  // CIQ-149: Wahoo, connected: Sync now asks the server for new rides, Disconnect says what goes.
  test('Settings: Wahoo connected, Sync now and Disconnect', async ({ page }) => {
    let synced = 0
    await page.route('**/api/wahoo/status', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: true, configured: true, name: null, connectedAt: '2026-12-20T10:00:00Z' }) }))
    await page.route('**/api/wahoo/sync', route => { synced++; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: true, saved: 0 }) }) })
    await page.goto('/athlete?settings=connections')
    const row = page.getByRole('listitem').filter({ has: page.getByText('Rides direct from your Wahoo', { exact: false }).or(page.getByText('Every ride from your Wahoo', { exact: false })) }).first()
    await expect(row.getByText('Connected · since', { exact: false })).toBeVisible()
    await expect(row.getByText('New rides arrive when your Wahoo uploads')).toBeVisible()
    // CIQ-255: Wahoo's API Agreement: a clear link to the rider's Wahoo account, and a support contact.
    await expect(row.getByRole('link', { name: 'Your Wahoo account' })).toHaveAttribute('href', 'https://www.wahoofitness.com/customer/account/login')
    await expect(page.getByRole('link', { name: 'hello@cadenceiqcycling.com' })).toHaveAttribute('href', 'mailto:hello@cadenceiqcycling.com')
    await row.getByRole('button', { name: 'Sync now' }).click()
    await expect.poll(() => synced).toBe(1)
    await row.getByRole('button', { name: 'Disconnect' }).click()
    await expect(row.getByText('deletes the rides it saved from Wahoo', { exact: false })).toBeVisible()
  })

  // CIQ-177: a Garmin watch as the wearable, through the Garmin Connect connection.
  test('Settings: Garmin watch under Wearables', async ({ page }) => {
    const garmin = { connected: true, configured: true, name: 'Garmin Connect', connectedAt: '2026-12-20T10:00:00Z', activities: true, healthApi: true, health: true, lastDay: '2026-12-22' }
    await page.route('**/api/garmin/status', route => route.fulfill({ json: garmin }))
    await page.goto('/athlete?settings=connections')
    const wearables = page.getByRole('region', { name: 'Wearables' })
    const row = wearables.getByRole('listitem').filter({ hasText: 'Garmin watch' })
    await expect(row.getByText('Through Garmin Connect')).toBeVisible()
    await expect(row.getByText('Last day received Dec 22, 2026')).toBeVisible()
    await expect(row.getByRole('button', { name: 'Disconnect' })).toHaveCount(0)
  })

  test('Settings: Garmin watch with health sharing off', async ({ page }) => {
    await page.route('**/api/garmin/status', route => route.fulfill({ json: { connected: true, configured: true, activities: true, healthApi: true, health: false } }))
    await page.goto('/athlete?settings=connections')
    const row = page.getByRole('region', { name: 'Wearables' }).getByRole('listitem').filter({ hasText: 'Garmin watch' })
    await expect(row.getByText('Health data sharing is off in Garmin Connect', { exact: false })).toBeVisible()
  })

  // CIQ-190: a rider (ME is not in app_admins) sees no owner card once the check has answered.
  test('Settings: no admin cards for a rider', async ({ page }) => {
    const checked = page.waitForResponse(r => r.url().includes('/rest/v1/app_admins'))
    await page.goto('/athlete?settings=connections')
    await checked
    await expect(page.getByText('Your data').first()).toBeVisible()
    await expect(page.getByRole('region', { name: 'Admin' })).toHaveCount(0)
    await expect(page.getByText('Beta testers')).toHaveCount(0)
    await expect(page.getByText('Garmin push')).toHaveCount(0)
  })

  // …and the owner gets them, together, in the Admin section.
  test('Settings: the Admin section for the owner', async ({ page }) => {
    await page.route(`${SUPABASE}/rest/v1/app_admins**`, route => {
      const one = (route.request().headers().accept ?? '').includes('pgrst.object')
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(one ? { user_id: ME } : [{ user_id: ME }]) })
    })
    await page.goto('/athlete?settings=connections')
    const admin = page.getByRole('region', { name: 'Admin' })
    await expect(admin).toBeVisible()
    await admin.getByText('Admin', { exact: true }).click()
    await expect(admin.getByText('Beta testers').first()).toBeVisible()
  })

  // CIQ-277: the owner's queue of reported deals: counts and notes, never who reported; Remove
  // sends the reason picked, Keep clears it.
  test('Settings: reported deals for the owner', async ({ page }) => {
    await page.route(`${SUPABASE}/rest/v1/app_admins**`, route => {
      const one = (route.request().headers().accept ?? '').includes('pgrst.object')
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(one ? { user_id: ME } : [{ user_id: ME }]) })
    })
    await page.route(`${SUPABASE}/rest/v1/rpc/reported_deals`, route => route.fulfill({ json: [
      { id: 'd-bad', user_id: '33333333-3333-4333-8333-333333333333', first_name: 'Sam', last_initial: 'K', kind: 'link', title: 'Too good to be true wheels',
        item_type: 'Wheels', url: 'https://cheap.example/w', note: null, status: 'active', created_at: '2026-12-20T10:00:00Z',
        reports: 3, reasons: { scam: 2, spam: 1 }, notes: ['Price makes no sense'], held: true },
      { id: 'd-ok', user_id: '44444444-4444-4444-8444-444444444444', first_name: 'Jo', last_initial: 'P', kind: 'listing', title: 'Old saddle',
        item_type: 'Saddle', url: null, note: null, status: 'active', created_at: '2026-12-22T10:00:00Z',
        reports: 1, reasons: { offensive: 1 }, notes: null, held: false },
    ] }))
    const moderated = []
    await page.route(`${SUPABASE}/rest/v1/rpc/moderate_deal`, route => { moderated.push(route.request().postDataJSON()); return route.fulfill({ status: 204, body: '' }) })
    await page.goto('/athlete?settings=connections')
    const admin = page.getByRole('region', { name: 'Admin' })
    await admin.getByText('Admin', { exact: true }).click()
    const queue = admin.getByTestId('reported-deals')
    await expect(queue.getByTestId('reported-deal')).toHaveCount(2)
    const bad = queue.getByLabel('Too good to be true wheels')
    await expect(bad.getByText('Hidden until you look')).toBeVisible()
    await expect(bad.getByText('3 reports: Looks like a scam × 2 · Spam or not a real deal × 1')).toBeVisible()
    await expect(bad.getByText('Price makes no sense')).toBeVisible()
    await expect(bad.getByLabel('Remove because')).toHaveValue('scam')
    await bad.getByRole('button', { name: 'Remove' }).click()
    await expect(queue.getByTestId('reported-deal')).toHaveCount(1)
    await queue.getByLabel('Old saddle').getByRole('button', { name: 'Keep' }).click()
    await expect(queue.getByText('No reported deals.')).toBeVisible()
    expect(moderated).toEqual([{ target: 'd-bad', action: 'remove', reason: 'scam' }, { target: 'd-ok', action: 'keep', reason: null }])
  })

  // CIQ-332: on a phone the page ends above the floating Feedback pill.
  test('Feedback pill clears the last line on a phone', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone only')
    await page.goto('/equipment')
    await expect(page.getByRole('button', { name: 'Feedback' })).toBeVisible()
    const gap = await page.evaluate(() => {
      const m = document.querySelector('main')
      m.scrollTop = m.scrollHeight
      const pill = [...document.querySelectorAll('button')].find(b => b.textContent === 'Feedback').getBoundingClientRect()
      const last = Math.max(...[...m.querySelectorAll('*')].filter(e => !e.children.length && e.getBoundingClientRect().height).map(e => e.getBoundingClientRect().bottom))
      return pill.top - last
    })
    expect(gap).toBeGreaterThanOrEqual(0)
  })

  test('Account', async ({ page }) => {
    await page.goto('/account')
    await expect(page.getByText('Launch CadenceIQ').first()).toBeVisible()
    // No entitlements row → Free (CIQ-157), never a made-up tier
    const plan = page.getByRole('region', { name: 'Your plan' })
    await expect(plan.getByText('Free', { exact: true })).toBeVisible()
    await expect(plan.getByText(/free while it.s in beta/)).toBeVisible()
    // CIQ-314: one Launch button, apps that aren't connected in one line, riders' words, Your data in the same panel look.
    await expect(page.getByRole('link', { name: 'Launch CadenceIQ' })).toHaveCount(1)
    await expect(page.getByText('Not connected:')).toBeVisible()
    await expect(page.getByText(/this server/)).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Your data' }).getByRole('button', { name: 'Download my data' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'Sign-in' }).getByRole('button', { name: 'Sign out' })).toBeVisible()
  })
})

// CIQ-158: one gate for every feature. The same screens as Free, Base and Peak: what's locked
// says which plan has it, and nothing errors on any tier.
for (const [tier, name] of [['free', 'Free'], ['base', 'Base'], ['peak', 'Peak']]) {
  test.describe(`as ${name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.route(`${SUPABASE}/rest/v1/entitlements**`, grantRoute(tier))
    })

    test('Account shows the plan', async ({ page }) => {
      await page.goto('/account')
      const plan = page.getByRole('region', { name: 'Your plan' })
      await expect(plan.getByText(name, { exact: true })).toBeVisible()
      await expect(page.getByRole('region', { name: 'Compare plans' })).toHaveCount(0) // CIQ-261
    })

    test('Analytics ranges', async ({ page }) => {
      await page.goto('/athlete')
      await page.getByRole('tab', { name: 'Analytics', exact: true }).click()
      await expect(page.getByText('Performance management chart')).toBeVisible()
      const sixMonths = page.getByRole('button', { name: '6M' })
      if (tier === 'free') {
        await expect(sixMonths).toBeDisabled()
        await expect(page.getByRole('link', { name: 'Compare plans' })).toHaveCount(0) // CIQ-261
      } else {
        await sixMonths.click()
        await expect(sixMonths).toHaveAttribute('aria-pressed', 'true')
      }
    })

    test('What the coach remembers', async ({ page }) => {
      await page.goto('/athlete?settings=connections')
      await expect(page.getByText('Your data').first()).toBeVisible()
      if (tier === 'free') {
        await expect(page.locator('[data-locked="coachMemory"]')).toBeVisible()
        await expect(page.getByRole('textbox', { name: 'New memory' })).toHaveCount(0)
      } else {
        await expect(page.getByRole('textbox', { name: 'New memory' })).toBeVisible()
      }
    })

    test('My Garage', async ({ page }) => {
      await page.goto('/equipment')
      await expect(page.getByText('Parts & builds').first()).toBeVisible()
    })
  })
}

// CIQ-232: the rider's own heart rate zones in the Profile drawer, and back to the worked-out ones.
test('own heart rate zones', async ({ page }) => {
  await page.goto('/athlete')
  await page.getByRole('button', { name: 'Your menu' }).click()
  await page.getByRole('button', { name: 'Profile', exact: true }).click()
  await expect(page.getByText('From your threshold heart rate')).toBeVisible()
  await page.getByRole('button', { name: 'Set my own' }).click()
  await expect(page.getByText('Your own zones')).toBeVisible()
  await page.getByLabel('Z2 to').fill('155')
  await expect(page.getByLabel('Z3 from')).toHaveValue('156')
  await page.getByRole('button', { name: 'Reset to threshold HR' }).click()
  await expect(page.getByText('From your threshold heart rate')).toBeVisible()
})
