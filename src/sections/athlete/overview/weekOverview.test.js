import { describe, it, expect } from 'vitest'
import { overviewHeader, fitnessSummary, weekSummary, weekType, sessionPurpose, bodySummary, checkInSummary, checkLevel, todayBar, FITNESS_MIN_DAYS } from './weekOverview.js'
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
    expect(fitnessSummary({ rides: [], day: DAY })).toMatchObject({ state: 'none', answer: 'No rides yet', rideDays: 0, points: [] })
  })
  // CIQ-242: a plan but no rides yet is a baseline still to build, with the same one step.
  it('builds a baseline with a plan and no rides', () => {
    expect(fitnessSummary({ rides: [], day: DAY, hasPlan: true })).toMatchObject({ state: 'baseline', answer: 'Building your baseline', rideDays: 0, details: [] })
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
    expect(f.answer).toBe('Rising')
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
    expect(f.details.join(' ')).toMatch(/1 ride without power, from ride time/)
  })

  it('says when recent load came from heart rate, and asks for a threshold only when it would help (CIQ-243)', () => {
    const measured = ridesEvery(60, 80).map(r => ({ ...r, tss_estimated: false }))
    const hr = fitnessSummary({ rides: [...measured, { date: DAY, est_tss: 70, tss_estimated: true, tss_method: 'hr', heart_rate: 140 }], day: DAY })
    expect(hr.details.join(' ')).toMatch(/from heart rate\./)
    expect(hr.details.join(' ')).not.toMatch(/threshold heart rate/)
    const time = fitnessSummary({ rides: [...measured, { date: DAY, est_tss: 50, tss_estimated: true, tss_method: 'time', heart_rate: 138 }], day: DAY })
    expect(time.details.join(' ')).toMatch(/Add your threshold heart rate/)
  })
  it('explains fitness, today, the change and the 8-week start in Details', () => {
    const [what, numbers] = fitnessSummary({ rides: ridesEvery(60, 80), day: DAY }).details
    expect(what).toBe('Fitness is your average daily training load over the last 6 weeks.')
    expect(numbers).toMatch(/^Today \d+, \+[\d.]+ on a week ago, \d+ eight weeks ago\.$/)
  })
})

const wk = (start, extra) => ({ start, end: addDays(start, 6), label: 'Base', phase: 'base', focus: 'Endurance, lots of Z2', ...extra })

describe('weekType', () => {
  const block = [wk('2026-12-07', { tss: 400 }), wk('2026-12-14', { tss: 450 }), wk('2026-12-21', { tss: 500 })]
  it('reads the biggest week of its block as peak volume, the others as building', () => {
    expect(weekType(block[2], { block, prev: block[1] })).toBe('Peak volume')
    expect(weekType(block[1], { block, prev: block[0] })).toBe('Building')
  })
  it('calls weeks that tie for biggest building, not peak', () => {
    const level = [wk('2026-12-07', { tss: 450 }), wk('2026-12-14', { tss: 450 })]
    expect(weekType(level[1], { block: level, prev: level[0] })).toBe('Building')
  })
  it('reads recovery, taper and race weeks', () => {
    expect(weekType(wk('2026-12-28', { tss: 300 }), { block, prev: block[2] })).toBe('Recovery')
    expect(weekType(wk('2026-12-28', { easeOff: true }))).toBe('Recovery')
    expect(weekType(wk('2026-12-28', { phase: 'recovery' }))).toBe('Recovery')
    expect(weekType(wk('2026-12-28', { phase: 'taper' }))).toBe('Taper')
    expect(weekType(wk('2026-12-28', { phase: 'race' }))).toBe('Race week')
  })
  it('needs no target to call a week building', () => {
    expect(weekType(wk('2026-12-21'), { block: [wk('2026-12-21')] })).toBe('Building')
  })
})

describe('sessionPurpose', () => {
  it('names what a key session is for', () => {
    expect(sessionPurpose({ kind: 'hard', zones: ['Z2', 'Z5+'] })).toMatch(/^VO2/)
    expect(sessionPurpose({ kind: 'hard', zones: ['Z2', 'Z4'] })).toMatch(/^threshold/)
    expect(sessionPurpose({ kind: 'long', zones: ['Z2'] })).toMatch(/^long ride/)
    expect(sessionPurpose({ kind: 'hard', zones: ['Z2', 'Z4'] }, 0.9)).toMatch(/^sweet spot/)
    expect(sessionPurpose({ kind: 'hard', zones: ['Z2', 'Z4'] }, 1.0)).toMatch(/^threshold/)
  })
})

const strip = { start: '2026-12-21', planned: true, nextWeek: 'Next week: 4 sessions.', days: [
  { date: '2026-12-21', dow: 'Mon', past: true, key: false, planned: true, label: 'Spin', kind: 'easy' },
  { date: '2026-12-22', dow: 'Tue', today: true, key: true, planned: true, label: '30/15s', sub: '2h 30m', kind: 'hard' },
  { date: '2026-12-23', dow: 'Wed', key: false, planned: true, label: 'Endurance', kind: 'endurance' },
  ...['Thu', 'Fri', 'Sat', 'Sun'].map((dow, i) => ({ date: addDays('2026-12-24', i), dow, key: false, planned: false })),
] }
const vo2 = { type: 'bike', totalMin: 150, blocks: [{ type: 'steady', durationMin: 90, ftpPct: 60 }, { type: 'hard_easy', sets: 6, workMin: 3, restMin: 3, workFtpPct: 120 }, { type: 'steady', durationMin: 24, ftpPct: 55 }] }

describe('weekSummary', () => {
  const seasonWeeks = [wk('2026-12-07', { tss: 400, blockWeek: 1 }), wk('2026-12-14', { tss: 450, blockWeek: 2 }), wk('2026-12-21', { tss: 500, blockWeek: 3 }),
    wk('2026-12-28', { tss: 300, blockWeek: 4, label: 'Recovery', phase: 'recovery' })]
  const rides = [{ date: '2026-12-21', moving_time_s: 5400, est_tss: 60 }, { date: '2026-12-14', moving_time_s: 7200, est_tss: 100 }]
  const workouts = { '2026-12-22': [vo2], '2026-12-23': [{ type: 'bike', totalMin: 90 }] }
  const w = weekSummary({ strip, seasonWeeks, rides, workouts })

  it('answers with the week type, its hours and key days', () => {
    expect(w.state).toBe('ok')
    expect(w.answer).toBe('Peak volume')
    expect(w.sub).toBe('1h 30m of 5h 30m done · 1 key day') // 1h 30m ridden Monday + 2h 30m + 1h 30m planned
  })
  it('says what is ridden when the week has no sessions yet', () => {
    const bare = weekSummary({ strip: { ...strip, planned: false }, seasonWeeks, rides })
    expect(bare.sub).toBe('1h 30m ridden so far')
  })
  it('draws the block: done weeks, this week, and the recovery week ahead', () => {
    expect(w.hours.map(b => b.label)).toEqual(['W1', 'W2', 'W3', 'R'])
    expect(w.hours[1]).toMatchObject({ hours: 2, now: false, future: false })
    expect(w.hours[2]).toMatchObject({ hours: 5.5, now: true })
    expect(w.hours[3]).toMatchObject({ future: true, recovery: true })
    expect(w.hours[3].hours).toBeGreaterThan(0) // from its target at the rider's TSS an hour
  })
  it('lists the key sessions with their purpose, the lighter days and next week', () => {
    expect(w.details[0]).toBe('Endurance, lots of Z2 · week 3 of 3 of Base.')
    expect(w.details).toContain('Tue: 30/15s (2h 30m), VO2 work: raises your ceiling')
    expect(w.details).toContain('Lighter: Thu, Fri, Sat, Sun')
  })
  it('lists the weeks coming up, with their type and hours', () => {
    expect(w.upcoming).toEqual([{ label: 'Next week', type: 'Recovery', hours: expect.any(Number) }])
    expect(w.details.join(' ')).not.toContain('Next week')
  })
  it('asks for a plan without one, with the last 6 weeks ridden', () => {
    const none = weekSummary({ strip: { ...strip, planned: false }, rides })
    expect(none).toMatchObject({ state: 'none', answer: 'No plan yet', details: [] })
    expect(none.hours).toHaveLength(6)
    expect(none.hours.at(-1)).toMatchObject({ label: 'Now', now: true, hours: 1.5 })
    expect(none.hours.at(-2)).toMatchObject({ label: 'Dec 14', hours: 2 })
  })
  it('without a season plan, planned sessions still get a week', () => {
    const p = weekSummary({ strip, rides, workouts })
    expect(p.answer).toBe('Your planned week')
    expect(p.hours).toHaveLength(6)
    expect(p.upcoming).toEqual([])
    const later = weekSummary({ strip, rides, workouts: { ...workouts, '2027-01-06': [{ type: 'bike', totalMin: 90 }] } })
    expect(later.upcoming).toEqual([{ label: 'Jan 4', type: 'Planned', hours: 1.5 }])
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
    expect(b.answer).toBe('Well recovered')
    expect(b.points).toHaveLength(7)
    expect(b.band[0]).toBeLessThan(b.band[1])
  })
  it('calls out short sleep and low HRV', () => {
    const r = recoveries(30)
    for (let i = 1; i <= 2; i++) Object.assign(r[addDays(DAY, -i)], { hrv: 40, sleep: 6 })
    const b = bodySummary({ recoveries: r, today: { hrv: 61, sleep: 6, rhr: 50 }, day: DAY })
    expect(b.answer).toBe('Some fatigue')
    expect(b.sub).toBe('Sleep is running short')
    expect(b.points.at(-1)).toEqual({ date: DAY, hrv: 61 })
  })
  it('names HRV first when it makes it Needs recovery, with a line per signal', () => {
    const r = recoveries(30)
    for (let i = 1; i <= 3; i++) Object.assign(r[addDays(DAY, -i)], { hrv: 40, sleep: 6, rhr: 58 })
    const b = bodySummary({ recoveries: r, day: DAY })
    expect(b).toMatchObject({ answer: 'Needs recovery', sub: 'HRV under your normal on 3 of 7 days' })
    expect(b.details).toHaveLength(3)
    expect(b.details[0]).toMatch(/^HRV \d+ ms this week, normal/)
    expect(b.details[1]).toMatch(/^Resting heart rate \d+ bpm, usually/)
    expect(b.details[2]).toMatch(/^Sleep [\d.]+ h a night, usually/)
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
  it('shows the ride once ridden, nothing connected, and no plan (CIQ-241)', () => {
    const rides = [{ name: 'Morning spin', moving_time_s: 1800, est_tss: 20 }, { name: 'Group ride', moving_time_s: 5400, est_tss: 80.4 }]
    expect(todayBar({ items: [{ type: 'bike', name: 'Plan' }], rides })).toMatchObject({ state: 'ridden', name: 'Group ride', length: '2h', tss: 100 })
    expect(todayBar({ connected: false })).toMatchObject({ state: 'empty', name: 'Nothing connected yet' })
    expect(todayBar({ items: [{ type: 'rest' }], connected: false }).state).toBe('rest')
    expect(todayBar({ hasPlan: true })).toMatchObject({ state: 'none', hasPlan: true })
    expect(todayBar({ items: [{ type: 'bike', name: 'Plan' }], choice: { option: 'easier', kind: 'rest', label: 'Rest day', workoutId: null } }))
      .toMatchObject({ state: 'rest', name: 'Rest day', picked: true })
  })
})

describe('body card without a wearable (CIQ-239)', () => {
  const ck = (date, extra) => ({ date, stress: 'none', injury: 'none', illness: 'none', ...extra })
  it('weighs each answer', () => {
    expect(checkLevel(ck(DAY))).toBe(0)
    expect(checkLevel(ck(DAY, { stress: 'mild' }))).toBe(1)
    expect(checkLevel(ck(DAY, { illness: 'mild', stress: 'mild' }))).toBe(2)
    expect(checkLevel(ck(DAY, { injury: 'severe' }))).toBe(3)
  })
  it('asks how you feel with no wearable and no check-ins', () => {
    const b = bodySummary({ recoveries: {}, day: DAY, checkIns: [ck(DAY), ck(addDays(DAY, -1))] })
    expect(b).toMatchObject({ state: 'none', answer: 'No wearable yet', sub: 'Tell us how you feel each morning, or connect a wearable' })
  })
  it('answers from the check-ins and names the latest heavy one', () => {
    const b = bodySummary({ recoveries: {}, day: DAY, checkIns: [ck(addDays(DAY, -3), { stress: 'mild' }), ck(addDays(DAY, -1), { illness: 'mild' })] })
    expect(b).toMatchObject({ state: 'checkin', answer: 'Some fatigue', sub: 'A head cold on Mon' })
    expect(b.checks).toHaveLength(7)
    expect(b.checks.at(-2).level).toBe(2)
    expect(b.checks.at(-1).level).toBe(null)
    expect(b.details[0]).toBe('Stress: Sat')
    expect(b.details.at(-1)).toMatch(/A wearable adds HRV/)
  })
  it('struggles when something stops training in the last 3 days or with 3 heavy days', () => {
    expect(checkInSummary({ day: DAY, checkIns: [ck(DAY, { illness: 'sick' })] })).toMatchObject({ answer: 'Needs recovery', sub: 'You are sick today' })
    const heavy = [1, 3, 5].map(n => ck(addDays(DAY, -n), { stress: 'moderate' }))
    expect(checkInSummary({ day: DAY, checkIns: heavy }).answer).toBe('Needs recovery')
    expect(checkInSummary({ day: DAY, checkIns: [ck(addDays(DAY, -4), { stress: 'mild' })] }).answer).toBe('Well recovered')
  })
  it('reads the wearable first when there is one', () => {
    const b = bodySummary({ recoveries: {}, today: { hrv: 60, sleep: 7, rhr: 50 }, day: DAY, checkIns: [ck(DAY, { illness: 'sick' })] })
    expect(b.state).toBe('baseline')
  })
  it('reads the morning check-in (CIQ-240)', () => {
    const am = (date, sleep, legs, energy) => ck(date, { morning: { sleep, legs, energy } })
    const good = bodySummary({ recoveries: {}, day: DAY, checkIns: [am(DAY, 'good', 'fresh', 'ok')] })
    expect(good).toMatchObject({ state: 'checkin', answer: 'Well recovered', sub: 'You felt good this morning' })
    expect(good.checks.at(-1).level).toBe(0)
    expect(good.details[0]).toBe('Mornings: Tue 88')
    const low = checkInSummary({ day: DAY, checkIns: [am(addDays(DAY, -1), 'poor', 'heavy', 'low')] })
    expect(low).toMatchObject({ answer: 'Some fatigue', sub: 'Poor sleep, heavy legs and low energy on Mon' })
    const sick = checkInSummary({ day: DAY, checkIns: [{ ...am(DAY, 'ok', 'heavy', 'ok'), illness: 'mild' }] })
    expect(sick.sub).toBe('A head cold today')
    const greens = [1, 2, 3].map(n => am(addDays(DAY, -n), 'ok', 'normal', 'ok'))
    expect(checkInSummary({ day: DAY, checkIns: greens }).answer).toBe('Well recovered')
  })
})
