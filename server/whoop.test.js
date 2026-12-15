import { describe, it, expect } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { whoopDayRows } = require('./whoop.cjs')

// Made-up Whoop v2 records: one night's sleep, the recovery scored from it and its cycle.
const sleep = {
  id: 'sl1', start: '2026-12-09T05:00:00Z', end: '2026-12-09T13:00:00Z', timezone_offset: '-07:00', nap: false,
  score_state: 'SCORED',
  score: { stage_summary: { total_light_sleep_time_milli: 4 * 3600000, total_slow_wave_sleep_time_milli: 1.5 * 3600000, total_rem_sleep_time_milli: 1.5 * 3600000 },
    sleep_efficiency_percentage: 91.4, sleep_performance_percentage: 88 },
}
const cycle = { id: 7, start: '2026-12-09T13:00:00Z', timezone_offset: '-07:00', score_state: 'SCORED', score: { strain: 12.34, kilojoule: 10000 } }
const recovery = { cycle_id: 7, sleep_id: 'sl1', created_at: '2026-12-09T13:05:00Z', score_state: 'SCORED',
  score: { recovery_score: 72, hrv_rmssd_milli: 61.6, resting_heart_rate: 48.2 } }

describe('whoopDayRows (CIQ-13, calories CIQ-131)', () => {
  it('makes one row for the wake date with recovery, sleep, strain and calories', () => {
    const [row] = whoopDayRows([recovery], [sleep], [cycle], '2026-12-01')
    expect(row).toMatchObject({
      date: '2026-12-09', recovery_score: 72, hrv_ms: 62, resting_hr: 48, sleep_hours: 7,
      strain: 12.3, calories: 2390, wake_time: '2026-12-09T13:00:00Z',
    })
  })
  it('leaves calories empty when the cycle has none', () => {
    const [row] = whoopDayRows([recovery], [sleep], [{ ...cycle, score: { strain: 5 } }], '2026-12-01')
    expect(row.calories).toBeNull()
  })
  it('skips unscored recoveries and days before since', () => {
    expect(whoopDayRows([{ ...recovery, score_state: 'PENDING_SCORE' }], [sleep], [cycle], '2026-12-01')).toEqual([])
    expect(whoopDayRows([recovery], [sleep], [cycle], '2026-12-10')).toEqual([])
  })
})
