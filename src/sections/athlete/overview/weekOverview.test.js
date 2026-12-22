import { describe, it, expect } from 'vitest'
import { overviewHeader, fitnessSummary, weekSummary, bodySummary, todayBar, FITNESS_MIN_DAYS } from './weekOverview'
import { addDays } from '../../../lib/pmc'

const DAY = '2026-12-22' // a Tuesday

describe('overviewHeader', () => {
  it('names the plan block and week, and the next race', () => {
    const seasonWeeks = [{ start: '2026-12-21', end: '2026-12-27', label: 'Base', blockWeek: 2, blockWeeks: 3 }]
    const h = overviewHeader({ day: DAY, seasonWeeks, races: [{ name: 'Canyon Lake', date: '2027-02-20', priority: 'A Race' }] })
    expect(h.title).toBe('Base · week 2 of 3')
    expect(h.race).toEqual({ name: 'Canyon Lake', days: 60 })
    expect(h.date).toContain('Tuesday')
  })
  it('reads This week without a plan, and no race', () => {
    expect(overviewHeader({ day: DAY })).toMatchObject({ title: 'This week', race: null })
  })
})

const ridesEvery = (days, tss, from = DAY) => Array.from({ length: days }, (_, i) => ({ date: addDays(from, -i), est_tss: tss, moving_time_s: 3600 }))

describe('fitnessSummary', () => {
  it('asks to connect with no rides', () => {
    expect(fitnessSummary({ rides: [], day: DAY })).toMatchObject({ state: 'none', points: [] })
  })
  it('builds a baseline before two weeks of rides', () => {
    const f = fitnessSummary({ rides: ridesEvery(FITNESS_MIN_DAYS - 2, 60), day: DAY })
    expect(f.state).toBe('baseline')
    expect(f.sub).toBe('12 ride days so far · 14 days of riding to start')
    expect(f.points).toEqual([])
  })
  it('says rising when fitness climbs over the week', () => {
    const f = fitnessSummary({ rides: ridesEvery(60, 80), day: DAY })
    expect(f.state).toBe('ok')
    expect(f.answer).toBe('Yes, rising')
    expect(f.points).toHaveLength(9)
    expect(f.points.at(-1).date).toBe(DAY)
    expect(f.sub).toMatch(/^Fitness \d+ · \+[\d.]+ this week$/)
  })
  it('says dipping after a week off', () => {
    const rides = ridesEvery(60, 80, addDays(DAY, -8))
    expect(fitnessSummary({ rides, day: DAY }).answer).toBe('Dipping')
  })
  it('reads a dip in an easier, taper or recovery week as planned', () => {
    const rides = ridesEvery(60, 80, addDays(DAY, -8))
    for (const seasonWeek of [{ phase: 'base', easeOff: true }, { phase: 'taper' }, { phase: 'recovery' }]) {
      const f = fitnessSummary({ rides, day: DAY, seasonWeek })
      expect(f.answer).toBe('Dipping, as planned')
      expect(f.details.join(' ')).toMatch(/expected/)
    }
    expect(fitnessSummary({ rides, day: DAY, seasonWeek: { phase: 'build' } }).answer).toBe('Dipping')
  })
  it('holds steady when the load matches fitness', () => {
    const rides = ridesEvery(400, 50)
    expect(fitnessSummary({ rides, day: DAY }).answer).toBe('Holding steady')
  })
  it('says estimated when recent load came from ride time', () => {
    const measured = ridesEvery(60, 80).map(r => ({ ...r, tss_estimated: false }))
    expect(fitnessSummary({ rides: measured, day: DAY }).estimated).toBe(false)
    const mixed = [...measured, { date: DAY, est_tss: 50, tss_estimated: true }]
    const f = fitnessSummary({ rides: mixed, day: DAY })
    expect(f.sub).toMatch(/· estimated$/)
    expect(f.details.join(' ')).toMatch(/estimated from ride time/)
  })
  it('explains fitness, today, the change and the 8-week start in Details', () => {
    const [what, numbers] = fitnessSummary({ rides: ridesEvery(60, 80), day: DAY }).details
    expect(what).toBe('Fitness is your average daily training load over the last 6 weeks.')
    expect(numbers).toMatch(/^Today \d+, \+[\d.]+ on a week ago, \d+ eight weeks ago\.$/)
  })
})

const strip = { start: '2026-12-21', planned: true, nextWeek: 'Next week: 4 sessions.', days: [
  { date: '2026-12-21', dow: 'Mon', past: true, key: false, planned: true, label: 'Spin' },
  { date: '2026-12-22', dow: 'Tue', past: false, key: true, planned: true, label: '30/15s', sub: '2h 30m' },
  ...['Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dow, i) => ({ date: addDays('2026-12-23', i), dow, past: false, key: false, planned: false })),
] }

describe('weekSummary', () => {
  it('names the season week, its hours and key days', () => {
    const workouts = { '2026-12-22': [{ type: 'bike', totalMin: 150 }] }
    const rides = [{ date: '2026-12-21', moving_time_s: 5400 }, { date: '2026-12-14', moving_time_s: 7200 }]
    const w = weekSummary({ strip, seasonWeek: { label: 'Base', focus: 'Endurance, lots of Z2' }, rides, workouts })
    expect(w.answer).toBe('Base')
    expect(w.sub).toBe('4h · 1 key day')
    expect(w.hours.at(-1)).toMatchObject({ label: 'Now', hours: 4, now: true })
    expect(w.hours.at(-2).hours).toBe(2)
    expect(w.details).toContain('Tue: 30/15s (2h 30m)')
  })
  it('reads a recovery week', () => {
    expect(weekSummary({ strip, seasonWeek: { label: 'Base', easeOff: true } }).answer).toBe('Recovery week')
  })
  it('asks for a plan when there is none, still drawing the weeks ridden', () => {
    const w = weekSummary({ strip: { ...strip, planned: false }, rides: [{ date: '2026-12-14', moving_time_s: 3600 }] })
    expect(w.state).toBe('none')
    expect(w.hours.at(-2).hours).toBe(1)
  })
})

const recoveries = n => Object.fromEntries(Array.from({ length: n }, (_, i) => {
  const date = addDays(DAY, -1 - i)
  return [date, { date, hrv: 60 + (i % 3), rhr: 50, sleep: 8 }]
}))

describe('bodySummary', () => {
  it('asks for a wearable without one', () => {
    expect(bodySummary({ day: DAY })).toMatchObject({ state: 'none', points: [] })
  })
  it('learns the normal before 7 mornings', () => {
    expect(bodySummary({ recoveries: recoveries(4), day: DAY })).toMatchObject({ state: 'baseline', sub: '4 of 7 mornings so far' })
  })
  it('absorbs it when HRV stays in the band', () => {
    const b = bodySummary({ recoveries: recoveries(30), day: DAY })
    expect(b.answer).toBe('Absorbing it')
    expect(b.points).toHaveLength(7)
    expect(b.band[0]).toBeLessThan(b.band[1])
  })
  it('calls out short sleep and low HRV', () => {
    const r = recoveries(30)
    for (let i = 1; i <= 2; i++) Object.assign(r[addDays(DAY, -i)], { hrv: 40, sleep: 6 })
    const b = bodySummary({ recoveries: r, today: { hrv: 61, sleep: 6, rhr: 50 }, day: DAY })
    expect(b.answer).toBe('Holding up')
    expect(b.sub).toBe('Sleep is running short')
    expect(b.points.at(-1)).toEqual({ date: DAY, hrv: 61 })
  })
})

describe('todayBar', () => {
  it('shows the planned ride with its length', () => {
    const t = todayBar({ items: [{ type: 'bike', name: '30/15s', totalMin: 150, blocks: [] }] })
    expect(t).toMatchObject({ state: 'planned', name: '30/15s', length: '2h 30m' })
  })
  it('shows the pick once made', () => {
    const items = [{ id: 'a', type: 'bike', name: 'Plan' }, { id: 'b', type: 'bike', name: 'Easier' }]
    expect(todayBar({ items, choice: { workoutId: 'b' } }).name).toBe('Easier')
  })
  it('reads a rest day and no plan', () => {
    expect(todayBar({ items: [{ type: 'rest' }] }).state).toBe('rest')
    expect(todayBar({}).state).toBe('none')
  })
})
