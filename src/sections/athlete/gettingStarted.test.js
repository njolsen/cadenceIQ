import { describe, it, expect } from 'vitest'
import { gettingStartedSteps, showGettingStarted, skipStep, hideGettingStarted } from './gettingStarted'

const fresh = { ftp: null, strava: { connected: false, configured: true }, whoop: { connected: false, configured: true }, season: null, races: [], bikes: 0 }
const view = steps => steps.map(s => `${s.key}:${s.done ? 'done' : s.skipped ? 'skipped' : s.checking ? 'checking' : 'todo'}`)

describe('Getting started (CIQ-30)', () => {
  it('lists every step as to do for a new rider', () => {
    const steps = gettingStartedSteps(fresh)
    expect(view(steps)).toEqual(['ftp:todo', 'strava:todo', 'whoop:todo', 'season:todo', 'bike:todo'])
    expect(showGettingStarted(steps)).toBe(true)
  })

  it('ticks steps from the rider\'s data: a race alone counts as a season', () => {
    const steps = gettingStartedSteps({ ...fresh, ftp: 250, strava: { connected: true }, races: [{ id: 'r' }], bikes: 1 })
    expect(view(steps)).toEqual(['ftp:done', 'strava:done', 'whoop:todo', 'season:done', 'bike:done'])
  })

  it('shows checking while a status loads, and leaves out apps the server can\'t connect', () => {
    expect(view(gettingStartedSteps({ ...fresh, strava: undefined, bikes: null }))).toEqual(['ftp:todo', 'strava:checking', 'whoop:todo', 'season:todo', 'bike:checking'])
    expect(view(gettingStartedSteps({ ...fresh, whoop: { connected: false, configured: false } })).map(s => s.split(':')[0])).toEqual(['ftp', 'strava', 'season', 'bike'])
  })

  it('goes away when every step is done or skipped, or once hidden', () => {
    let onboarding = { skipped: [], hiddenAt: null }
    for (const key of ['ftp', 'whoop', 'season', 'bike']) onboarding = skipStep(onboarding, key)
    const almost = gettingStartedSteps(fresh, onboarding)
    expect(view(almost)).toEqual(['ftp:skipped', 'strava:todo', 'whoop:skipped', 'season:skipped', 'bike:skipped'])
    expect(showGettingStarted(almost, onboarding)).toBe(true)
    const all = gettingStartedSteps({ ...fresh, strava: { connected: true } }, onboarding)
    expect(showGettingStarted(all, onboarding)).toBe(false)
    expect(showGettingStarted(gettingStartedSteps(fresh), hideGettingStarted({}, new Date('2026-12-11T12:00:00Z')))).toBe(false)
  })

  it('a skipped step that gets done counts as done', () => {
    expect(view(gettingStartedSteps({ ...fresh, ftp: 240 }, { skipped: ['ftp'] }))[0]).toBe('ftp:done')
  })
})
