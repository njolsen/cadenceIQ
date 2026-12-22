import { describe, it, expect } from 'vitest'
import { adviceFactors, adviceChanges, recoveryBaseline } from './adviceWhy'
import { dayScores, dayOutlook } from './readiness'
import { toHHMM } from './dayTime'

const DAY = '2026-12-09'
// A day ending at 22:00 that starts with 4 booked hours (no calendar points), leaving a
// window of `hours` before bed.
const day = (hours, extra = {}) => {
  const wake = 22 - hours - 4
  return { wake: toHHMM(wake), bed: '22:00', blocks: [{ id: 'b', type: 'work', label: 'Work', start: toHHMM(wake), end: toHHMM(wake + 4) }], stress: 'none', injury: 'none', ...extra }
}
// The wearable is read against a typical 60 here (no usual): recovery score = 75 + recovery − 60.
// With no rides the readiness is recovery × 60% + life × 40%.
const scoresFor = (d, recovery, context = {}) => dayScores({ ...d, recovery, ...context })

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
    expect(f.map(x => x.text)).toEqual(['Only a 1h free window', 'Readiness 97', 'HRV down 12% on your 7-day average'])
    expect(f.map(x => x.tone)).toEqual(['bad', 'good', 'bad'])
  })
  it('readiness, the body and what moved the score, strongest first', () => {
    const d = day(2, { stress: 'severe' })
    const f = adviceFactors({ scores: scoresFor(d, 40), whoop: { recovery: 40, sleep: 5.5, rhr: 58 }, baseline: { hrv: null, rhr: 52, sleep: null }, limit: 5 })
    expect(f.map(x => x.text)).toEqual(['Readiness 45', 'Only 5.5 h of sleep', 'A 40 recovery: up to 150 min', 'Severe stress: life −70', 'Resting HR up 6 bpm on your average'])
  })
  it('names a race close by and what it was judged as', () => {
    const outlook = dayOutlook({ day: DAY, races: [{ name: 'Crit', priority: 'A Race', date: '2026-12-14' }] })
    expect(adviceFactors({ scores: scoresFor(day(4), 60, { outlook }), limit: 5 }).map(x => x.text)).toContain('Race week: an A race in 5 days')
  })
  it('names a cap', () => {
    const f = adviceFactors({ scores: scoresFor(day(4, { illness: 'sick' }), 90) })
    expect(f[0]).toEqual({ text: 'Sick: readiness capped at 30', tone: 'bad' })
    expect(adviceFactors({ scores: scoresFor(day(4, { illness: 'severe' }), 90) })[0].text).toBe('Very sick: readiness capped at 15')
  })
  it('with nothing but the day, says the cap; a roomy window counts in favour', () => {
    const f = adviceFactors({ scores: scoresFor(day(4), null), limit: 5 })
    expect(f.slice(0, 2)).toEqual([
      { text: 'Only your day to go on (no rides yet, no wearable): readiness capped at 75', tone: 'bad' },
      { text: 'Readiness 75', tone: 'good' },
    ])
    expect(f.map(x => x.text)).toContain('4h free window')
  })
  it('no wearable is never a reason against the advice (CIQ-167)', () => {
    const f = adviceFactors({ scores: scoresFor(day(4), null, { load: { ctl: 50, atl: 50, yesterdayTss: 0 } }), limit: 10 })
    expect(f.map(x => x.text).join(' ')).not.toMatch(/wearable|recovery/i)
  })
  it('marks what holds ride numbers, so it never goes to the AI coach', () => {
    const outlook = dayOutlook({ day: DAY, seasonWeeks: [{ start: '2026-12-07', end: '2026-12-13', phase: 'base' }] })
    const f = adviceFactors({ scores: scoresFor(day(4), 80, { load: { ctl: 50, atl: 60, yesterdayTss: 75 }, outlook }), limit: 6 })
    expect(f.filter(x => x.ride).map(x => x.text)).toEqual(['Readiness 79', 'Yesterday 75 TSS, 1.5× a usual day: 55/100'])
    expect(f.map(x => x.text)).toContain('Base phase') // the plan, not rides
    expect(adviceFactors({ scores: scoresFor(day(4), 80) }).some(x => x.ride)).toBe(false)
  })
  it('marks everything read from Oura, so it never goes to the AI coach (CIQ-170)', () => {
    const scores = scoresFor(day(4), 40)
    const whoop = { recovery: 40, hrv: 40, rhr: 58, sleep: 6, source: 'oura' }
    const baseline = { hrv: 60, rhr: 50, sleep: 7.5 }
    const f = adviceFactors({ scores, whoop, baseline, limit: 10 })
    const sent = f.filter(x => !x.ride).map(x => x.text).join(' ')
    expect(sent).not.toMatch(/HRV|Resting HR|sleep|Readiness|ecovery/)
    expect(f.some(x => x.ride && /HRV/.test(x.text))).toBe(true)
    // The same readings from Whoop may go.
    const whoopF = adviceFactors({ scores, whoop: { ...whoop, source: 'whoop' }, baseline, limit: 10 })
    expect(whoopF.some(x => x.ride)).toBe(false)
  })
  it('falls back to the direction since yesterday when there is no baseline', () => {
    const d = day(4)
    const f = adviceFactors({ scores: scoresFor(d, 70), whoop: { recovery: 70, hrvTrend: 'down' } })
    expect(f.map(x => x.text)).toContain('HRV down since yesterday')
  })
})

describe('adviceChanges', () => {
  it('the nearest readiness and window changes, up and down', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5, { stress: 'mild' }), 45) })).toEqual([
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
  it('without rides or a wearable, works from the cap of 75', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5), null) })[0]).toBe('A 3h window (now 2h 30m): Long ride · 3h+')
  })
})

describe('scoreless reasons (CIQ-234)', () => {
  it('leave out the readiness score, the parts and the readiness changes', () => {
    const scores = scoresFor(day(3, { stress: 'severe', illness: 'sick' }), 20)
    expect(adviceFactors({ scores, limit: 10 }).map(f => f.text).join(' ')).toMatch(/Readiness/)
    const texts = adviceFactors({ scores, scoreless: true, limit: 10 }).map(f => f.text).join(' | ')
    expect(texts).not.toMatch(/Readiness|\/100|capped|life −/)
    expect(adviceChanges({ scores, scoreless: true }).join(' ')).not.toMatch(/Readiness/)
  })
})
