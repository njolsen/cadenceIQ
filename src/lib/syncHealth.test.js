import { describe, it, expect } from 'vitest'
import { failStreaks, alerting, isStale, streakAlert, ALERT_NIGHTS } from './syncHealth'

const run = (user_id, provider, status, day, error) => ({ user_id, provider, status, started_at: `2026-12-${String(day).padStart(2, '0')}T12:23:00Z`, error })

describe('failStreaks', () => {
  const runs = [
    run('a', 'strava', 'ok', 8), run('a', 'strava', 'error', 9, 'x'), run('a', 'strava', 'error', 11, 'Strava 401'), run('a', 'strava', 'error', 10, 'y'),
    run('a', 'whoop', 'error', 10, 'z'), run('a', 'whoop', 'ok', 11),
    run('b', 'strava', 'error', 11, 'Strava 500'),
  ]
  it('counts the latest failures in a row per rider and provider, in any order', () => {
    const s = Object.fromEntries(failStreaks(runs).map(x => [`${x.userId}|${x.provider}`, x]))
    expect(s['a|strava']).toMatchObject({ nights: 3, lastError: 'Strava 401', lastOkAt: '2026-12-08T12:23:00Z', lastRunAt: '2026-12-11T12:23:00Z' })
    expect(s['a|whoop']).toMatchObject({ nights: 0, lastError: null })
    expect(s['b|strava']).toMatchObject({ nights: 1, lastOkAt: null })
  })
  it('alerts from two nights, longest first', () => {
    expect(ALERT_NIGHTS).toBe(2)
    expect(alerting(failStreaks(runs)).map(s => `${s.userId}|${s.provider}`)).toEqual(['a|strava'])
    expect(alerting(failStreaks([...runs, run('b', 'strava', 'error', 12, 'again'), run('b', 'strava', 'error', 13, 'again')])).map(s => s.nights)).toEqual([3, 3])
    expect(failStreaks([])).toEqual([])
  })
})

describe('isStale', () => {
  const now = new Date('2026-12-12T20:00:00Z').getTime()
  it('flags a job that has not run for a day and a half', () => {
    expect(isStale('2026-12-12T12:23:00Z', now)).toBe(false)
    expect(isStale('2026-12-11T06:00:00Z', now)).toBe(true)
    expect(isStale(null, now)).toBe(false)
  })
})

describe('streakAlert', () => {
  it('speaks up from two failed nights', () => {
    expect(streakAlert(1)).toBeNull()
    expect(streakAlert(undefined)).toBeNull()
    expect(streakAlert(2, true)).toBe('The nightly sync failed the last 2 nights. Try Sync now, or disconnect and connect again.')
    expect(streakAlert(4)).toBe('The nightly sync failed the last 4 nights. Disconnect and connect again.')
  })
})
