import process from 'node:process'
import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { ouraDayRows, ouraSince, getAuthUrl, SCOPE } = require('./oura.cjs')

const readiness = [{ day: '2026-12-15', score: 82 }, { day: '2026-12-16', score: 64 }, { day: '2026-12-10', score: 70 }]
const sleeps = [
  { day: '2026-12-16', type: 'late_nap', total_sleep_duration: 1800, average_hrv: 99, lowest_heart_rate: 40 },
  { day: '2026-12-16', type: 'long_sleep', total_sleep_duration: 26100, average_hrv: 47.6, lowest_heart_rate: 51.2, efficiency: 88, bedtime_end: '2026-12-16T06:40:00-05:00' },
  { day: '2026-12-15', type: 'rest', total_sleep_duration: 30000, average_hrv: 10 },
  { day: '2026-12-15', type: 'sleep', total_sleep_duration: 21600, average_hrv: 55, lowest_heart_rate: 49 },
]
const activity = [{ day: '2026-12-16', total_calories: 2650.4 }, { day: '2026-12-17', total_calories: 900 }]

describe('Oura days (CIQ-170)', () => {
  it('turns readiness, the main sleep and calories into one row per day from `since`', () => {
    const rows = ouraDayRows(readiness, sleeps, activity, '2026-12-15')
    expect(rows.map(r => r.date)).toEqual(['2026-12-15', '2026-12-16', '2026-12-17'])
    expect(rows[1]).toEqual({
      date: '2026-12-16', source: 'oura', recovery_score: 64, hrv_ms: 48, resting_hr: 51,
      sleep_hours: 7.25, sleep_efficiency: 88, calories: 2650, wake_time: '2026-12-16T06:40:00-05:00',
    })
    // No long_sleep: the longest sleep that isn't a rest period.
    expect(rows[0]).toMatchObject({ recovery_score: 82, hrv_ms: 55, resting_hr: 49, sleep_hours: 6 })
    // A day with only calories so far (today) is kept; nothing is made up for the rest.
    expect(rows[2]).toMatchObject({ recovery_score: null, hrv_ms: null, sleep_hours: null, calories: 900 })
  })

  it('leaves out readings out of range and days with nothing', () => {
    const rows = ouraDayRows([{ day: '2026-12-16', score: 140 }], [{ day: '2026-12-16', type: 'long_sleep', average_hrv: 900 }], [], '2026-12-01')
    expect(rows).toEqual([])
  })

  it('starts a few days before the newest saved day, else 180 days back', async () => {
    const db = newest => ({
      from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: newest ? [{ date: newest }] : [], error: null }) }) }) }) }) }),
    })
    const now = Date.parse('2026-12-17T12:00:00Z')
    expect(await ouraSince(db('2026-12-16'), 'u1', now)).toBe('2026-12-13')
    expect(await ouraSince(db(null), 'u1', now)).toBe('2026-06-20')
  })

  it('asks only for the daily scope, and only once it is set up', () => {
    expect(SCOPE).toBe('daily')
    const saved = { ...process.env }
    delete process.env.OURA_CLIENT_ID
    expect(() => getAuthUrl('s')).toThrow(/OURA_CLIENT_ID/)
    process.env.OURA_CLIENT_ID = 'id'; process.env.OURA_CLIENT_SECRET = 'secret'
    const url = new URL(getAuthUrl('state1'))
    expect(url.origin + url.pathname).toBe('https://cloud.ouraring.com/oauth/authorize')
    expect(url.searchParams.get('scope')).toBe('daily')
    expect(url.searchParams.get('state')).toBe('state1')
    expect(url.searchParams.has('client_secret')).toBe(false)
    process.env = saved
  })
})
