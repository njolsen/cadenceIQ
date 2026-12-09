import { describe, it, expect } from 'vitest'
import { adviceFactors, adviceChanges, recoveryBaseline } from './adviceWhy'
import { dayScores } from './readiness'

const DAY = '2026-12-09'
// A day from 06:00 to 22:00 with commitments that leave a window of `hours` before bed.
const day = (hours, extra = {}) => ({
  wake: '06:00', bed: '22:00', blocks: [{ id: 'b', type: 'work', label: 'Work', start: '06:00', end: `${String(22 - hours).padStart(2, '0')}:00` }],
  stress: 'none', injury: 'none', loggedAt: null, ...extra,
})
const scoresFor = (d, recovery) => dayScores({ ...d, recovery })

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
    const f = adviceFactors({ scores: scoresFor(d, 80), day: d, whoop: { recovery: 80, hrv: 53, sleep: 7.5 }, baseline: { hrv: 60, rhr: null, sleep: null } })
    expect(f.map(x => x.text)).toEqual(['Only a 1h free window', 'Recovery 80%', 'HRV down 12% on your 7-day average'])
    expect(f.map(x => x.tone)).toEqual(['bad', 'good', 'bad'])
  })
  it('once logged: readiness, short sleep, stress and a full day, strongest three', () => {
    const d = day(2, { loggedAt: `${DAY}T07:00:00Z`, stress: 'severe' })
    const f = adviceFactors({ scores: scoresFor(d, 40), day: d, whoop: { recovery: 40, sleep: 5.5, rhr: 58 }, baseline: { hrv: null, rhr: 52, sleep: null } })
    expect(f.map(x => x.text)).toEqual(['Severe stress (−45)', 'Readiness 20', 'Only 5.5 h of sleep'])
  })
  it('without a reading it says the advice is a guess; a roomy window counts in favour', () => {
    const d = day(4)
    const f = adviceFactors({ scores: scoresFor(d, null), day: d })
    expect(f[0]).toEqual({ text: 'No recovery reading: the advice assumes moderate readiness', tone: 'neutral' })
    expect(f.map(x => x.text)).toContain('4h free window')
  })
  it('falls back to the direction since yesterday when there is no baseline', () => {
    const d = day(4)
    const f = adviceFactors({ scores: scoresFor(d, 70), day: d, whoop: { recovery: 70, hrvTrend: 'down' } })
    expect(f.map(x => x.text)).toContain('HRV down since yesterday')
  })
})

describe('adviceChanges', () => {
  it('the nearest readiness and window changes, up and down', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5), 68) })).toEqual([
      'Recovery 75+ (now 68): Threshold / tempo · 90–120 min',
      'A 3h window (now 2h 30m): Endurance · 2–3h',
      'Recovery under 45: Rest day',
    ])
  })
  it('high readiness, short window: more time moves it up, a much lower score down', () => {
    // Under 75 the advice stays an easy spin, so the next change down is under 45.
    expect(adviceChanges({ scores: scoresFor(day(1), 85) })).toEqual([
      'A 1h 15m window (now 1h): Intervals · 60–90 min',
      'Recovery under 45: Rest day',
    ])
  })
  it('without a reading, says a real score could move it', () => {
    expect(adviceChanges({ scores: scoresFor(day(2.5), null) })[0]).toMatch(/^A recovery reading: today assumes 60/)
  })
})
