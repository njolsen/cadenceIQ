import { describe, it, expect } from 'vitest'
import { loadTiles, performanceTiles } from './analyticsTiles'
import { todayIso } from '../../lib/dates'
import { addDays } from '../../lib/pmc'

const series = n => Array.from({ length: n }, (_, i) => ({ date: addDays(todayIso(), i - n + 1), ctl: 40 + i * 0.5, atl: 60, tsb: -20, tss: 50 }))

describe('loadTiles', () => {
  it('shows fitness with its 4-week change, fatigue and signed form (CIQ-296)', () => {
    const t = loadTiles(series(60), 84, null)
    expect(t.map(x => x.label)).toEqual(['Fitness (CTL)', 'Fatigue (ATL)', 'Form (TSB)'])
    expect(t[0].value).toBe(70)
    expect(t[0].note).toBe('+14')
    expect(t[1].value).toBe(60)
    expect(t[2].value).toBe('-20')
  })
  it('puts a plus on positive form and shows a dash value for no rides', () => {
    const rows = series(5).map(r => ({ ...r, tsb: 7 }))
    expect(loadTiles(rows, 84, null)[2].value).toBe('+7')
    const empty = loadTiles([], 84, null)
    expect(empty.map(x => x.value)).toEqual([undefined, undefined, null])
    expect(empty[0].note).toBeNull()
  })
})

describe('performanceTiles', () => {
  const range = { days: 28, long: '4 weeks' }
  const rides = [
    { date: todayIso(), moving_time_s: 3600 },
    { date: addDays(todayIso(), -3), moving_time_s: 5400 },
    { date: addDays(todayIso(), -90), moving_time_s: 7200 },
  ]
  it('counts the hours and rides in the range', () => {
    const t = performanceTiles(rides, range, { ftp: 250, weight: 70 })
    expect(t.map(x => x.value)).toEqual(['250 W', 3.6, 2.5, 2])
    expect(t[2].label).toBe('Hours, last 4 weeks')
  })
  it('leaves FTP and W/kg empty until they are entered', () => {
    const t = performanceTiles([], range, { ftp: null, weight: null })
    expect(t.map(x => x.value)).toEqual([null, null, 0, 0])
  })
})
