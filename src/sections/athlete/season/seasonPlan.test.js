import { describe, it, expect } from 'vitest'
import { seasonPlan, planSettings, planWeek, usualWeek, nextARace, PLAN_DEFAULTS } from './seasonPlan'

// 2027-01-04 is a Monday.
const season = (plan = {}, start = '2027-01-04', end = '2027-10-31') => ({ start, end, plan })
const race = (date, priority = 'A Race', name = `Race ${date}`) => ({ id: name, name, date, priority })
const phasesOf = p => p.weeks.map(w => w.phase)

describe('planSettings', () => {
  it('fills defaults and clamps', () => {
    expect(planSettings(null)).toEqual({ weeklyTss: null, ...PLAN_DEFAULTS, overrides: {} })
    const s = planSettings({ weeklyTss: '412.4', buildWeeks: 40, peakWeeks: -1, taperWeeks: 'x' })
    expect(s).toMatchObject({ weeklyTss: 412, buildWeeks: 12, peakWeeks: 0, taperWeeks: PLAN_DEFAULTS.taperWeeks })
    expect(planSettings({ weeklyTss: 0 }).weeklyTss).toBeNull()
  })
})

describe('seasonPlan', () => {
  it('needs a season and an A race', () => {
    expect(seasonPlan({ season: null }).status).toBe('no-season')
    expect(seasonPlan({ season: season(), races: [race('2027-06-06', 'B Race')] }).status).toBe('no-a-race')
    // An A race outside the season doesn't count.
    expect(seasonPlan({ season: season(), races: [race('2027-12-05')] }).status).toBe('no-a-race')
  })

  it('lays out base, build, peak, taper and race week backward from one A race', () => {
    // Race Sunday 2027-06-06 → race week starts Monday 2027-05-31 (week index 21).
    const p = seasonPlan({ season: season({ weeklyTss: 500 }), races: [race('2027-06-06')] })
    expect(p.status).toBe('ok')
    const ph = phasesOf(p)
    expect(p.weeks[0].start).toBe('2027-01-04')
    expect(ph.slice(0, 10)).toEqual(Array(10).fill('base'))
    expect(ph.slice(10, 18)).toEqual(Array(8).fill('build'))
    expect(ph.slice(18, 20)).toEqual(['peak', 'peak'])
    expect(ph[20]).toBe('taper')
    expect(p.weeks[21]).toMatchObject({ phase: 'race', start: '2027-05-31', end: '2027-06-06' })
    expect(ph[22]).toBe('recovery')
    expect(ph.slice(23).every(x => x === 'transition')).toBe(true)
    expect(p.weeks.at(-1).start).toBe('2027-10-25')
    expect(p.blocks.map(b => [b.phase, b.weeks])).toEqual([
      ['base', 10], ['build', 8], ['peak', 2], ['taper', 1], ['race', 1], ['recovery', 1], ['transition', ph.length - 23],
    ])
    expect(p.weeks[11].goal).toEqual({ id: 'Race 2027-06-06', name: 'Race 2027-06-06', date: '2027-06-06' })
  })

  it('sets weekly targets from the usual week: 3:1 ramps, taper and race week lighter', () => {
    const p = seasonPlan({ season: season({ weeklyTss: 500 }), races: [race('2027-06-06')] })
    const t = p.weeks.map(w => w.tss)
    expect(t.slice(0, 4)).toEqual([425, 450, 475, 325]) // base 85/90/95%, then ease off 65%
    expect(t.slice(10, 14)).toEqual([500, 525, 550, 325]) // build 100/105/110%, ease off
    expect(p.weeks[13].easeOff).toBe(true)
    expect(t.slice(18, 22)).toEqual([525, 475, 350, 250]) // peak, taper, race week
    expect(p.weeks[1].label).toBe('Base')
    expect(p.weeks[1].blockWeek).toBe(2)
    expect(p.weeks[1].blockWeeks).toBe(10)
  })

  it('has blocks but no targets without the usual week', () => {
    const p = seasonPlan({ season: season(), races: [race('2027-06-06')] })
    expect(p.weeks.every(w => w.tss === null)).toBe(true)
  })

  it('applies edits to a week and ignores ones outside the plan', () => {
    const p = seasonPlan({ season: season({ weeklyTss: 500, overrides: { '2027-01-11': 600, '2026-01-05': 1 } }), races: [race('2027-06-06')] })
    expect(p.weeks[1]).toMatchObject({ tss: 600, planned: 450, edited: true })
    expect(p.weeks[0].edited).toBe(false)
  })

  it('eases off a week with a B race', () => {
    const p = seasonPlan({ season: season({ weeklyTss: 500 }), races: [race('2027-06-06'), race('2027-01-09', 'B Race')] })
    expect(p.weeks[0].tss).toBe(360) // 500 × 0.85 × 0.85
    expect(p.weeks[0].races).toHaveLength(1)
  })

  it('re-plans around a second A race: recovery, then a shorter run-up', () => {
    const p = seasonPlan({ season: season({ weeklyTss: 500 }), races: [race('2027-06-06'), race('2027-08-15')] })
    // Race weeks 21 and 31; between them: recovery (22), then 8 weeks: build 5, peak 2, taper 1.
    const ph = phasesOf(p)
    expect(ph[22]).toBe('recovery')
    expect(ph.slice(23, 28)).toEqual(Array(5).fill('build'))
    expect(ph.slice(28, 31)).toEqual(['peak', 'peak', 'taper'])
    expect(ph[31]).toBe('race')
    expect(ph[32]).toBe('recovery')
    expect(p.weeks[25].goal.date).toBe('2027-08-15')
  })

  it('squeezes close A races: no recovery week, taper first', () => {
    const p = seasonPlan({ season: season(), races: [race('2027-06-06'), race('2027-06-20')] })
    const ph = phasesOf(p)
    expect(ph.slice(21, 24)).toEqual(['race', 'taper', 'race'])
  })

  it('cuts off the run-up before the season start', () => {
    // Season starts 2027-04-05 (week 0); race week starts 2027-05-10 (week 5).
    const p = seasonPlan({ season: season({}, '2027-04-05'), races: [race('2027-05-16')] })
    expect(p.weeks[0]).toMatchObject({ start: '2027-04-05', phase: 'build', blockWeek: 7, blockWeeks: 8 })
    expect(phasesOf(p).slice(0, 6)).toEqual(['build', 'build', 'peak', 'peak', 'taper', 'race'])
  })

  it('follows the settings', () => {
    const p = seasonPlan({ season: season({ buildWeeks: 4, peakWeeks: 1, taperWeeks: 2 }), races: [race('2027-06-06')] })
    const ph = phasesOf(p)
    expect(ph.slice(14, 22)).toEqual(['build', 'build', 'build', 'build', 'peak', 'taper', 'taper', 'race'])
  })

  it('starts the season mid-week on that Monday', () => {
    const p = seasonPlan({ season: season({}, '2027-01-07'), races: [race('2027-06-06')] })
    expect(p.weeks[0].start).toBe('2027-01-04')
  })
})

describe('planWeek / nextARace', () => {
  const p = seasonPlan({ season: season({ weeklyTss: 500 }), races: [race('2027-06-06'), race('2027-08-15')] })
  it('finds the week holding a day', () => {
    expect(planWeek(p, '2027-06-02').phase).toBe('race')
    expect(planWeek(p, '2026-06-02')).toBeNull()
  })
  it('finds the next A race', () => {
    expect(nextARace(p, '2027-06-01')).toMatchObject({ date: '2027-06-06', days: 5 })
    expect(nextARace(p, '2027-06-07')).toMatchObject({ date: '2027-08-15' })
    expect(nextARace(p, '2027-09-01')).toBeNull()
  })
})

describe('usualWeek', () => {
  it('averages the last 6 full weeks with riding', () => {
    const rides = [
      { date: '2027-03-01', est_tss: 200 }, { date: '2027-03-03', est_tss: 200 }, // week of 03-01: 400
      { date: '2027-03-10', est_tss: 300 }, // week of 03-08: 300
      { date: '2027-03-16', est_tss: 999 }, // this week: left out
      { date: '2027-01-01', est_tss: 999 }, // too old
    ]
    expect(usualWeek(rides, '2027-03-17')).toBe(350)
    expect(usualWeek(rides.slice(0, 2), '2027-03-17')).toBeNull()
  })
})
