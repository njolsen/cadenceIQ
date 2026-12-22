import { describe, it, expect } from 'vitest'
import { addDays } from '../../../lib/pmc'
import { todayOptions, loadContext, coachCall, ROLE_LABEL } from './todayOptions'
import { trainingRec } from './readiness'
import { stepLoad } from '../../../lib/pmc'
import { KIND_LEVEL } from '../../analytics/journal'

const DAY = '2026-12-09' // a Wednesday
// What dayScores() hands over: the best window (hours), the readiness the advice used, the advice.
const scores = (hours, readiness) => ({ availHours: hours, adviceReadiness: readiness, rec: trainingRec(hours, readiness) })
const byRole = r => Object.fromEntries(r.options.map(o => [o.role, o]))
// A planned threshold session: 15 min warm-up, sets × (work / 4 min), 10 min cool-down.
const plan = (sets, workMin, extra = {}) => ({
  id: 'w9', type: 'bike', name: `${sets}×${workMin} threshold`,
  blocks: [
    { id: 'a', type: 'warmup', durationMin: 15, ftpPct: 60 },
    { id: 'b', type: 'hard_easy', sets, workMin, restMin: 4, workFtpPct: 98, restFtpPct: 55 },
    { id: 'c', type: 'cooldown', durationMin: 10, ftpPct: 50 },
  ],
  ...extra,
})

describe('todayOptions without a plan', () => {
  it("green readiness, 2.5 h window: easier / coach's pick / push yourself", () => {
    const r = todayOptions({ scores: scores(2.5, 80) })
    const { easier, pick, push } = byRole(r)
    expect(r.options.map(o => o.role)).toEqual(['easier', 'pick', 'push'])
    expect(pick).toMatchObject({ kind: 'hard', name: 'Threshold 6×8', planned: false })
    expect(easier.kind).toBe('endurance')
    expect(push).toMatchObject({ kind: 'hard', capped: null, blocked: false })
    expect(push.tss).toBeGreaterThan(pick.tss)
    expect(pick.tss).toBeGreaterThan(easier.tss)
    expect(pick.zones).toContain('Z4')
    expect(pick.workout).toMatchObject({ type: 'bike', name: 'Threshold 6×8', totalMin: pick.minutes, tss: pick.tss })
    expect(r.coach).toEqual({ matches: 'pick', option: null, change: null })
    expect(coachCall(r)).toBe(pick)
  })

  it('yellow readiness, 1.5 h window: easy spin / endurance / intervals', () => {
    const { easier, pick, push } = byRole(todayOptions({ scores: scores(1.5, 60) }))
    expect([easier.kind, pick.kind, push.kind]).toEqual(['easy', 'endurance', 'hard'])
    expect(pick).toMatchObject({ minutes: 90, zones: ['Z1', 'Z2'] }) // warm-up + cool-down in Z1
    expect(pick.why).toBe(trainingRec(1.5, 60).desc)
  })

  it('red readiness: rest, and push yourself stays an easy spin and says why', () => {
    const { easier, pick, push } = byRole(todayOptions({ scores: scores(4, 25) }))
    expect([easier.kind, pick.kind, push.kind]).toEqual(['rest', 'rest', 'easy'])
    expect(push.blocked).toBe(false)
    expect(push.capped).toMatch(/in the red today/)
    expect(easier.workout).toBeNull()
  })

  it('short windows: a 40 min gap still allows a spin; 20 min blocks push yourself', () => {
    const forty = byRole(todayOptions({ scores: scores(40 / 60, 80) }))
    expect(forty.pick.kind).toBe('rest') // trainingRec: no time today
    expect(forty.push).toMatchObject({ kind: 'easy', minutes: 30 })
    const twenty = byRole(todayOptions({ scores: scores(20 / 60, 80) }))
    expect(twenty.push).toMatchObject({ blocked: true, workout: null, capped: 'Capped by your longest free window (20 min).' })
  })

  it("the window blocks push yourself when one step harder doesn't fit", () => {
    const { pick, push } = byRole(todayOptions({ scores: scores(0.9, 70) })) // 54 min
    expect(pick.kind).toBe('easy')
    expect(push.blocked).toBe(true)
    expect(push.capped).toMatch(/54 min/)
  })

  it('long window, green: endurance / long ride / long ride with tempo', () => {
    const { easier, pick, push } = byRole(todayOptions({ scores: scores(4, 85) }))
    expect(pick).toMatchObject({ kind: 'long', name: 'Long ride', minutes: 240 })
    expect(push).toMatchObject({ kind: 'long', name: 'Long ride with tempo' })
    expect(push.zones).toContain('Z3')
    expect(easier).toMatchObject({ kind: 'endurance', minutes: 135 })
  })

  it("the coach's pick always matches the advice, and nothing is longer than the window or hard in the red", () => {
    for (const hours of [0.3, 0.6, 0.9, 1.2, 1.5, 1.9, 2.2, 2.8, 3.2, 5]) {
      for (const readiness of [null, 20, 40, 50, 65, 76, 90]) {
        const { options } = todayOptions({ scores: scores(hours, readiness) })
        const [easier, pick, push] = options
        const at = `${hours} h, readiness ${readiness}`
        expect(pick.kind, at).toBe(trainingRec(hours, readiness).kind)
        for (const o of options) expect(o.minutes, at).toBeLessThanOrEqual(hours * 60)
        expect(KIND_LEVEL[easier.kind]).toBeLessThanOrEqual(KIND_LEVEL[pick.kind])
        if (!push.blocked) expect(push.step, at).toBeGreaterThan(pick.step)
        if (readiness != null && readiness < 34) expect(options.some(o => o.kind === 'hard' || o.kind === 'long'), at).toBe(false)
      }
    }
  })

  it("projects tomorrow's form from fitness and fatigue, today's rides included", () => {
    const load = { ctl: 50, atl: 60, last7Tss: 380, doneTss: 20 }
    const r = todayOptions({ scores: scores(2.5, 80), load })
    expect(r.form).toBe(-10)
    expect(r.usualWeek).toBe(350)
    const [e, p, x] = r.options
    expect(p.tomorrowTsb).toBe(Math.round(stepLoad(load, 20 + p.tss).tsb))
    expect(e.tomorrowTsb).toBeGreaterThan(p.tomorrowTsb)
    expect(p.tomorrowTsb).toBeGreaterThan(x.tomorrowTsb)
    expect(todayOptions({ scores: scores(2.5, 80) }).options[1].tomorrowTsb).toBeNull()
  })

  it('blocks push yourself: deep form, a race in 2 days, a heavy week', () => {
    const deep = byRole(todayOptions({ scores: scores(2.5, 80), load: { ctl: 50, atl: 85, last7Tss: 300, doneTss: 0 } }))
    expect(deep.push.blocked).toBe(true)
    expect(deep.push.capped).toMatch(/Form is already -35/)
    const race = byRole(todayOptions({ scores: scores(2.5, 80), race: { name: 'Tour of the Catskills', days: 1 } }))
    expect(race.push).toMatchObject({ blocked: true, capped: 'Tour of the Catskills is in 1 day: nothing harder than the advice.' })
    // CIQ-142: an A / B race the plan already gets you to too tired.
    const tired = { name: 'Valley RR', days: 9, forecast: { status: 'fatigued', tsb: -12, priority: 'A Race', change: null } }
    expect(byRole(todayOptions({ scores: scores(2.5, 80), race: tired })).push).toMatchObject({ blocked: true, capped: 'Valley RR is in 9 days and the plan already gets you there too tired (form -12 projected): not today.' })
    expect(byRole(todayOptions({ scores: scores(2.5, 80), race: { ...tired, forecast: { ...tired.forecast, priority: 'C Race' } } })).push.blocked).toBe(false)
    const heavy = byRole(todayOptions({ scores: scores(2.5, 80), load: { ctl: 40, atl: 45, last7Tss: 450, doneTss: 0 } }))
    expect(heavy.push.capped).toMatch(/450 TSS in the last 7 days.*\(280\)/)
  })
})

describe('todayOptions with a planned workout', () => {
  it('plan says = the calendar workout; push yourself adds a set; the coach agrees when the day allows', () => {
    const planned = plan(4, 8, { totalMin: 73, tss: 75 })
    const r = todayOptions({ scores: scores(2.5, 80), planned })
    const { easier, plan: p, push } = byRole(r)
    expect(r.options.map(o => o.role)).toEqual(['easier', 'plan', 'push'])
    expect(p).toMatchObject({ planned: true, name: '4×8 threshold', minutes: 73, tss: 75, kind: 'hard', workout: null, note: null })
    expect(push).toMatchObject({ name: '4×8 threshold + 1 set', kind: 'hard', blocked: false })
    expect(push.workout.blocks.find(b => b.type === 'hard_easy').sets).toBe(5)
    expect(push.why).toMatch(/5×8 instead of 4×8/)
    expect(easier).toMatchObject({ kind: 'endurance', minutes: 60 }) // no longer than the plan
    expect(easier.tss).toBeLessThan(p.tss)
    expect(r.coach.matches).toBe('plan')
    expect(coachCall(r)).toBe(p)
  })

  it("the coach trims the plan's sets when the advice is below it", () => {
    const r = todayOptions({ scores: scores(1.5, 60), planned: plan(3, 12) }) // advice: endurance
    expect(r.coach.matches).toBeNull()
    expect(r.coach.change).toBe('2×12 instead of 3×12')
    expect(r.coach.option).toMatchObject({ role: 'coach', name: '2×12 threshold' })
    expect(r.coach.option.workout.blocks.find(b => b.type === 'hard_easy').sets).toBe(2)
    expect(r.coach.option.tss).toBeLessThan(byRole(r).plan.tss)
  })

  it('a plan longer than the window: noted, and the coach cuts it to fit', () => {
    const r = todayOptions({ scores: scores(1.5, 85), planned: plan(6, 10) }) // 109 min in a 90 min window
    const p = byRole(r).plan
    expect(p.note).toBe('Longer than your longest free window (1h 30m).')
    expect(r.coach.option.minutes).toBeLessThanOrEqual(90)
    expect(r.coach.change).toMatch(/×10 instead of 6×10/)
  })

  it('red readiness: the coach drops the plan for rest and push yourself is blocked', () => {
    const r = todayOptions({ scores: scores(2.5, 25), planned: plan(4, 8) })
    expect(r.coach.option).toMatchObject({ role: 'coach', kind: 'rest' })
    expect(byRole(r).push).toMatchObject({ blocked: true })
    expect(byRole(r).push.capped).toMatch(/red/)
  })

  it('a plan without blocks still gets a bigger day from the templates', () => {
    const r = todayOptions({ scores: scores(2.5, 80), planned: { id: 'w1', type: 'bike', name: 'Endurance', totalMin: 90, tss: 70, blocks: [{ type: 'recovery', durationMin: 90, ftpPct: 70 }] } })
    expect(byRole(r).plan.kind).toBe('endurance')
    expect(byRole(r).push).toMatchObject({ name: 'Endurance, 30 min longer', minutes: 120 })
  })

  it("each choice shows where it takes the week's TSS", () => {
    const week = { start: '2026-12-07', doneTss: 120, plannedTss: 400 }
    const r = todayOptions({ scores: scores(2.5, 80), planned: plan(4, 8, { tss: 75 }), week })
    expect(byRole(r).plan.weekTss).toBe(195)
    expect(r.week).toBe(week)
  })
})

describe('ROLE_LABEL', () => {
  it('reads picks saved before CIQ-83 under the new names', () => {
    expect([ROLE_LABEL.conservative, ROLE_LABEL.balanced, ROLE_LABEL.ambitious]).toEqual(['Easier', "Coach's pick", 'Push yourself'])
    expect(ROLE_LABEL.coach).toBe("Coach's version")
  })
})

describe('loadContext', () => {
  it("yesterday's fitness / fatigue, the 7 days before today and today's rides so far", () => {
    const rides = [
      { date: '2026-11-20', est_tss: 100 },
      { date: '2026-12-02', est_tss: 60 },  // 7 days before: in
      { date: '2026-12-08', est_tss: 80 },
      { date: DAY, est_tss: 30 },
    ]
    const c = loadContext(rides, DAY)
    expect(c).toMatchObject({ last7Tss: 140, doneTss: 30 })
    expect(c.ctl).toBeGreaterThan(0)
    expect(c.atl).toBeGreaterThan(c.ctl)
    expect(loadContext([], DAY)).toEqual({ ctl: null, atl: null, yesterdayTss: 0, last7Tss: 0, doneTss: 0 })
  })
  it("yesterday's TSS for readiness' fresh score (CIQ-124)", () => {
    const rides = [{ date: '2026-11-20', est_tss: 100 }, { date: addDays(DAY, -1), est_tss: 40 }, { date: addDays(DAY, -1), est_tss: 15.4 }, { date: DAY, est_tss: 90 }]
    expect(loadContext(rides, DAY).yesterdayTss).toBe(55)
  })
})

describe('todayOptions while easing back after time off (CIQ-182)', () => {
  const limit = { max: 1, why: 'Easing back after time off: an easy spin is as far as today goes.' }
  it('keeps the pick and push yourself within the limit', () => {
    const { pick, push } = byRole(todayOptions({ scores: scores(2.5, 80), limit }))
    expect(pick.kind).toBe('easy')
    expect(push).toMatchObject({ blocked: true, capped: limit.why })
  })
  it('an eased plan session stays the plan; nothing harder is offered', () => {
    const eased = { id: 'e', type: 'bike', name: 'Endurance ride', blocks: [{ id: 'x', type: 'recovery', durationMin: 70, ftpPct: 70 }] }
    const { plan: p, push } = byRole(todayOptions({ scores: scores(2.5, 80), planned: eased, limit: { max: 2, why: 'steady' } }))
    expect(p).toMatchObject({ name: 'Endurance ride', planned: true })
    expect(push).toMatchObject({ blocked: true, capped: 'steady' })
  })
})

describe('what the body allows today (CIQ-188)', () => {
  // The owner's day: a 59 recovery, a minor injury from a weekend crash, a 4-hour ride planned, a long free window.
  const long4h = { id: 'w4', type: 'bike', name: 'Long ride', blocks: [
    { id: 'a', type: 'warmup', durationMin: 10, ftpPct: 55 },
    { id: 'b', type: 'recovery', durationMin: 220, ftpPct: 70 },
    { id: 'c', type: 'cooldown', durationMin: 10, ftpPct: 50 },
  ] }
  const hurt = (readiness, body, hours = 6) => ({ ...scores(hours, readiness), body })

  it('a 59 recovery and a minor injury: nothing over 90 min of easy or endurance riding is offered', () => {
    const r = todayOptions({ scores: hurt(60, { injury: 'minor', illness: 'none', recovery: 59 }), planned: long4h })
    const { easier, plan: p, push } = byRole(r)
    expect(p.note).toMatch(/More than today allows/)
    expect(p.note).toMatch(/minor injury and a 59 recovery: up to 90 min of easy or endurance riding/)
    expect(push).toMatchObject({ blocked: true })
    expect(push.capped).toMatch(/90 min/)
    expect(easier.minutes).toBeLessThanOrEqual(90)
    const coach = coachCall(r)
    expect(coach.role).toBe('coach')
    expect(coach.minutes).toBeLessThanOrEqual(90)
    expect(['easy', 'endurance']).toContain(coach.kind)
  })

  it('a minor injury alone: endurance at most, 2 h; intervals become endurance', () => {
    const r = todayOptions({ scores: hurt(70, { injury: 'minor', recovery: null }), planned: plan(5, 8) })
    expect(byRole(r).push.blocked).toBe(true)
    expect(coachCall(r)).toMatchObject({ role: 'coach', kind: 'endurance' })
    expect(coachCall(r).minutes).toBeLessThanOrEqual(120)
  })

  it('a yellow recovery alone trims a long plan to 150 min but keeps it the plan', () => {
    const r = todayOptions({ scores: hurt(65, { recovery: 55 }), planned: long4h })
    const coach = coachCall(r)
    expect(coach.name).toMatch(/shortened/)
    expect(coach.minutes).toBeLessThanOrEqual(150)
  })

  it('a red recovery: an easy spin at most; a can\'t-train injury: rest', () => {
    const red = byRole(todayOptions({ scores: hurt(60, { recovery: 25 }) }))
    expect(red.pick.step).toBeLessThanOrEqual(1)
    const off = byRole(todayOptions({ scores: hurt(15, { injury: 'severe' }) }))
    expect(off.pick.step).toBe(0)
  })

  it('a green recovery and nothing logged changes nothing', () => {
    const a = todayOptions({ scores: scores(2.5, 80), planned: plan(5, 8) })
    const b = todayOptions({ scores: { ...scores(2.5, 80), body: { injury: 'none', illness: 'none', recovery: 80 } }, planned: plan(5, 8) })
    expect(b.options.map(o => [o.name, o.minutes])).toEqual(a.options.map(o => [o.name, o.minutes]))
  })
})

describe('a Rest day in the plan (CIQ-222)', () => {
  it('Plan says rest; Push yourself is a step up from it', () => {
    const { plan: middle, push } = byRole(todayOptions({ scores: scores(2.5, 80), planned: { id: 'r1', type: 'rest', name: 'Rest day' } }))
    expect(middle).toMatchObject({ name: 'Rest day', step: 0, kind: 'rest', minutes: 0, planned: true, why: 'A rest day in your plan.' })
    expect(push.step).toBe(1)
  })
})
