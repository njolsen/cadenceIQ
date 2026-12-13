import { describe, it, expect } from 'vitest'
import { adviceFactors, adviceChanges, recoveryBaseline } from './adviceWhy'
import { dayScores } from './readiness'
import { toHHMM } from './dayTime'

const DAY = '2026-12-09'
// A day ending at 22:00 that starts with 4 booked hours (no calendar points), leaving a
// window of `hours` before bed.
const day = (hours, extra = {}) => {
  const wake = 22 - hours - 4
  return { wake: toHHMM(wake), bed: '22:00', blocks: [{ id: 'b', type: 'work', label: 'Work', start: toHHMM(wake), end: toHHMM(wake + 4) }], stress: 'none', injury: 'none', ...extra }
}
const scoresFor = (d, recovery, yesterday = null) => dayScores({ ...d, recovery, yesterday })

describe('recoveryBaseline', () => {
  it('averages the week before the day, from 3 days with a value', () => {
    const rec = { '2026-12-08': { date: '2026-12-08', hrv: 60, rhr: 50, sleep: 7 }, '2026-12-07': { date: '2026-12-07', hrv: 70, rhr: 52, sleep: null },
      '2026-12-05': { date: '2026-12-05', hrv: 80, rhr: 54, sleep: 8 }, [DAY]: { date: DAY, hrv: 10, rhr: 90, sleep: 3 }, '2026-11-20': { date: '2026-11-20', hrv: 200 } }
    expect(recoveryBaseline(rec, DAY)).toEqual({ hrv: 70, rhr: 52, sleep: null })
  })
})

describe('adviceFactors', () => {
  it('names the window when it held the advice back, and the HRV drop against the week', () => {
    const d = day(1)
    const f = adviceFactors({ scores: scoresFor(d, 80), whoop: { recovery: 80, hrv: 53, sleep: 7.5 }, baseline: { hrv: 60, rhr: null, sleep: null } })
    expect(f.map(x => x.text)).toEqual(['Only a 1h free window', 'Readiness 80', 'HRV down 12% on your 7-day average'])
    expect(f.map(x => x.tone)).toEqual(['bad', 'good', 'bad'])
  })
  it('readiness, the body and what took the score down, strongest first', () => {
    const d = day(2, { stress: 'severe' })
    const f = adviceFactors({ scores: scoresFor(d, 40), whoop: { recovery: 40, sleep: 5.5, rhr: 58 }, baseline: { hrv: null, rhr: 52, sleep: null }, limit: 5 })
    expect(f.map(x => x.text)).toEqual(['Readiness 20', 'Only 5.5 h of sleep', 'Resting HR up 6 bpm on your average', 'Severe stress: −20'])
  })
  it('names a cap', () => {
    const f = adviceFactors({ scores: scoresFor(day(4, { illness: 'sick' }), 90) })
    expect(f[0]).toEqual({ text: 'Sick: readiness capped at 30', tone: 'bad' })
  })
  it('without a wearable says where the score started; a roomy window counts in favour', () => {
    const f = adviceFactors({ scores: scoresFor(day(4), null) })
    expect(f[1]).toEqual({ text: 'No wearable recovery: the score starts from 70', tone: 'neutral' })
    expect(f.map(x => x.text)).toContain('4h free window')
  })
  it('marks what holds ride numbers, so it never goes to the AI coach', () => {
    const f = adviceFactors({ scores: scoresFor(day(4), 80, { tss: 150, intensity: 0.92, ctl: 50 }), limit: 5 })
    expect(f.filter(x => x.ride).map(x => x.text)).toEqual(['Readiness 66', "Yesterday's ride, 150 TSS · IF 0.92: −14"])
    expect(adviceFactors({ scores: scoresFor(day(4), 80) }).some(x => x.ride)).toBe(false)
  })
  it('falls back to the direction since yesterday when there is no baseline', () => {
    const d = day(4)
    const f = adviceFactors({ scores: scoresFor(d, 70), whoop: { recovery: 70, hrvTrend: 'down' } })
    expect(f.map(x => x.text)).toContain('HRV down since yesterday')
  })
})

describe('adviceChanges', () => {
  it('the nearest readiness and window changes, up and down', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5), 68) })).toEqual([
      'Readiness 75+ (now 68): Threshold / tempo · 90–120 min',
      'A 3h window (now 2h 30m): Endurance · 2–3h',
      'Readiness under 45: Rest day',
    ])
  })
  it('high readiness, short window: more time moves it up, a much lower score down', () => {
    // Under 75 the advice stays an easy spin, so the next change down is under 45.
    expect(adviceChanges({ scores: scoresFor(day(1), 85) })).toEqual([
      'A 1h 15m window (now 1h): Intervals · 60–90 min',
      'Readiness under 45: Rest day',
    ])
  })
  it('without a wearable, works from the assumed start', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5), null) })[0]).toBe('Readiness 75+ (now 70): Threshold / tempo · 90–120 min')
  })
})
