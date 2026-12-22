import { describe, it, expect } from 'vitest'
import { pmcSeries, pmcFromRows, extendTo, addDays, historyStart, dailyTss } from './pmc'
import { activityRow, rowToActivity } from './activityRows'
import { mergeActivities } from './mergeActivities'

describe('addDays', () => {
  it('moves by calendar days across months, years and leap days', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(historyStart('2026-12-09')).toBe('2024-12-09')
  })
})

describe('pmcSeries', () => {
  it('follows the 42 / 7-day model from zero', () => {
    const s = pmcSeries([{ date: '2026-12-01', est_tss: 100 }], '2026-12-03')
    expect(s.map(p => p.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
    const kc = 1 - Math.exp(-1 / 42), ka = 1 - Math.exp(-1 / 7)
    expect(s[0].ctl).toBeCloseTo(100 * kc, 2)
    expect(s[0].atl).toBeCloseTo(100 * ka, 2)
    expect(s[2].ctl).toBeCloseTo(100 * kc * (1 - kc) ** 2, 2)
    expect(s[0].tsb).toBeCloseTo(s[0].ctl - s[0].atl, 1)
  })

  it('a steady 50 TSS a day settles at CTL ≈ ATL ≈ 50', () => {
    const acts = Array.from({ length: 400 }, (_, i) => ({ date: addDays('2026-12-01', -i), est_tss: 50 }))
    const last = pmcSeries(acts, '2026-12-01').at(-1)
    expect(last.ctl).toBeCloseTo(50, 0)
    expect(last.atl).toBeCloseTo(50, 0)
  })

  it('sums the day and ignores rides outside the 2-year window', () => {
    const t = dailyTss([{ date: '2026-12-01', est_tss: 30 }, { date: '2026-12-01', est_tss: 20 }, { date: '2020-01-01', est_tss: 99 }], '2024-12-01')
    expect(t).toEqual({ '2026-12-01': 50 })
  })

  it('is empty with no rides', () => expect(pmcSeries([], '2026-12-01')).toEqual([]))
})

describe('pmcFromRows (the nightly job) matches the app', () => {
  const end = '2026-12-09'
  const rows = []
  for (let i = 400; i >= 0; i--) {
    if (i % 3 === 0) continue
    const date = addDays(end, -i)
    rows.push(activityRow('u', { id: `zwift_${i}`, source: 'zwift', date, start_time: `${date}T13:00:00.000Z`, moving_time_s: 3600, normalized_power: 200 + (i % 40), avg_power: 190 }))
    if (i % 5 === 0) rows.push(activityRow('u', { id: `garmin_${i}`, source: 'garmin', date, start_time: `${date}T13:01:00.000Z`, moving_time_s: 3650, heart_rate: 140 }))
  }

  it('gives exactly the series the app computes from loaded rides', () => {
    const app = pmcSeries(mergeActivities(rows.map(r => rowToActivity(r, 280))), end)
    expect(pmcFromRows(rows, 280, end)).toEqual(app)
    expect(app.at(-1).date).toBe(end)
  })

  it('counts a ride recorded twice once', () => {
    const zwiftOnly = pmcSeries(rows.filter(r => r.source === 'zwift').map(r => rowToActivity(r, 280)), end)
    expect(pmcFromRows(rows, 280, end).map(p => p.tss)).toEqual(zwiftOnly.map(p => p.tss))
  })
})

describe('extendTo', () => {
  it('carries a stored series to today as rest days', () => {
    const s = pmcSeries([{ date: '2026-12-01', est_tss: 100 }], '2026-12-01')
    const ext = extendTo(s, '2026-12-04')
    const full = pmcSeries([{ date: '2026-12-01', est_tss: 100 }], '2026-12-04')
    expect(ext.map(p => p.date)).toEqual(full.map(p => p.date))
    ext.forEach((p, i) => expect(Math.abs(p.ctl - full[i].ctl)).toBeLessThanOrEqual(0.02))
  })
})

describe('pmcFromRows with a threshold heart rate (CIQ-243)', () => {
  it('scores rides without power from heart rate, like the app', () => {
    const rows = [{ source: 'garmin', external_id: '1', date: '2026-12-20', start_time: '2026-12-20T15:00:00Z', moving_time_s: 3600, avg_hr: 153 }]
    const scoring = { ftp: 250, thresholdHr: 170 }
    const byHr = pmcFromRows(rows, scoring, '2026-12-20')
    const byTime = pmcFromRows(rows, 250, '2026-12-20')
    expect(byHr.at(-1).tss).toBe(81) // 1 h × (153 / 170)² × 100
    expect(byTime.at(-1).tss).toBe(52)
    expect(byHr).toEqual(pmcSeries(mergeActivities(rows.map(r => rowToActivity(r, scoring))), '2026-12-20'))
  })
})
