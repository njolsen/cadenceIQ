import { describe, it, expect } from 'vitest'
import { gettingStartedSteps, showGettingStarted, skipStep, hideGettingStarted } from './gettingStarted.js'

const fresh = { ftp: null, strava: { connected: false, configured: true }, whoop: { connected: false, configured: true }, season: null, races: [], bikes: 0 }
const view = steps => steps.map(s => `${s.key}:${s.done ? 'done' : s.skipped ? 'skipped' : s.checking ? 'checking' : 'todo'}`)

describe('Getting started (CIQ-30)', () => {
  it('lists every step as to do for a new rider', () => {
    const steps = gettingStartedSteps(fresh)
    expect(view(steps)).toEqual(['ftp:todo', 'apps:todo', 'season:todo', 'bike:todo'])
    expect(showGettingStarted(steps)).toBe(true)
  })

  it('ticks steps from the rider\'s data: a race alone counts as a season', () => {
    const steps = gettingStartedSteps({ ...fresh, ftp: 250, strava: { connected: true }, races: [{ id: 'r' }], bikes: 1 })
    expect(view(steps)).toEqual(['ftp:done', 'apps:done', 'season:done', 'bike:done'])
  })

  it('shows checking while a status loads, and leaves out apps the server can\'t connect', () => {
    expect(view(gettingStartedSteps({ ...fresh, strava: undefined, bikes: null }))).toEqual(['ftp:todo', 'apps:checking', 'season:todo', 'bike:checking'])
    expect(view(gettingStartedSteps({ ...fresh, strava: undefined, whoop: { connected: true } }))[1]).toBe('apps:done')
    expect(view(gettingStartedSteps({ ...fresh, garmin: { connected: true } }))[1]).toBe('apps:done') // CIQ-116
    expect(view(gettingStartedSteps({ ...fresh, garmin: undefined }))[1]).toBe('apps:checking')
    expect(view(gettingStartedSteps({ ...fresh, whoop: { connected: false, configured: false } })).map(s => s.split(':')[0])).toEqual(['ftp', 'apps', 'season', 'bike'])
    const off = { connected: false, configured: false }
    expect(view(gettingStartedSteps({ ...fresh, strava: off, whoop: off })).map(s => s.split(':')[0])).toEqual(['ftp', 'season', 'bike'])
  })

  it('stays hidden until every step is known, so done steps never flash up as to-do', () => {
    const loading = gettingStartedSteps({ ...fresh, ftp: 250, season: null, races: [], bikes: null, seasonLoaded: false, strava: undefined })
    expect(view(loading)).toEqual(['ftp:done', 'apps:checking', 'season:checking', 'bike:checking'])
    expect(showGettingStarted(loading)).toBe(false)
    const loaded = gettingStartedSteps({ ...fresh, ftp: 250, seasonLoaded: true, strava: { connected: true }, races: [{ id: 'r' }], bikes: 1 })
    expect(showGettingStarted(loaded)).toBe(false)
    expect(showGettingStarted(gettingStartedSteps({ ...fresh, seasonLoaded: true }))).toBe(true)
  })

  it('goes away when every step is done or skipped, or once hidden', () => {
    let onboarding = { skipped: [], hiddenAt: null }
    for (const key of ['ftp', 'season', 'bike']) onboarding = skipStep(onboarding, key)
    const almost = gettingStartedSteps(fresh, onboarding)
    expect(view(almost)).toEqual(['ftp:skipped', 'apps:todo', 'season:skipped', 'bike:skipped'])
    expect(showGettingStarted(almost, onboarding)).toBe(true)
    const all = gettingStartedSteps({ ...fresh, strava: { connected: true } }, onboarding)
    expect(showGettingStarted(all, onboarding)).toBe(false)
    expect(showGettingStarted(gettingStartedSteps(fresh), hideGettingStarted({}, new Date('2026-12-11T12:00:00Z')))).toBe(false)
  })

  it('reads skips saved before CIQ-94: Strava and Whoop both skipped = apps skipped', () => {
    expect(view(gettingStartedSteps(fresh, { skipped: ['strava', 'whoop'] }))[1]).toBe('apps:skipped')
    expect(view(gettingStartedSteps(fresh, { skipped: ['strava'] }))[1]).toBe('apps:todo')
  })

  it('a skipped step that gets done counts as done', () => {
    expect(view(gettingStartedSteps({ ...fresh, ftp: 240 }, { skipped: ['ftp'] }))[0]).toBe('ftp:done')
  })

  it('Strava at its athlete limit (CIQ-140) is never a missing step, and the step leads with Garmin', () => {
    const full = { connected: false, configured: true, full: true }
    const steps = gettingStartedSteps({ ...fresh, strava: full, garmin: { connected: false, configured: true } })
    const apps = steps.find(s => s.key === 'apps')
    expect(apps.why).toMatch(/^Garmin/)
    expect(apps.why).not.toMatch(/Strava/)
    expect(view(steps)).toEqual(['ftp:todo', 'apps:todo', 'season:todo', 'bike:todo'])
    // With Strava full and nothing else the server can connect, the step goes rather than nag.
    const off = { connected: false, configured: false }
    expect(view(gettingStartedSteps({ ...fresh, strava: full, whoop: off, garmin: off })).map(s => s.split(':')[0])).toEqual(['ftp', 'season', 'bike'])
    // Garmin connected: done.
    expect(view(gettingStartedSteps({ ...fresh, strava: full, garmin: { connected: true } }))[1]).toBe('apps:done')
  })
})

