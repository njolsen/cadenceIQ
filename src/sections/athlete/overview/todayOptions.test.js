import { describe, it, expect } from 'vitest'
import { todayOptions, loadContext } from './todayOptions'
import { trainingRec } from './readiness'
import { stepLoad } from '../../../lib/pmc'
import { KIND_LEVEL } from '../../analytics/journal'

const DAY = '2026-12-09'
// What dayScores() hands over: the best window (hours), the readiness the advice used, the advice.
const scores = (hours, readiness) => ({ availHours: hours, adviceReadiness: readiness, rec: trainingRec(hours, readiness) })
const byRole = r => Object.fromEntries(r.options.map(o => [o.role, o]))

describe('todayOptions', () => {
  it('green readiness, 2.5 h window: endurance / threshold / bigger threshold', () => {
    const { conservative, balanced, ambitious } = byRole(todayOptions({ scores: scores(2.5, 80) }))
    expect(balanced).toMatchObject({ kind: 'hard', name: 'Threshold 6×8' })
    expect(conservative.kind).toBe('endurance')
    expect(ambitious).toMatchObject({ kind: 'hard', capped: null })
    expect(ambitious.tss).toBeGreaterThan(balanced.tss)
    expect(balanced.tss).toBeGreaterThan(conservative.tss)
    expect(balanced.zones).toContain('Z4')
    expect(balanced.workout).toMatchObject({ type: 'bike', name: 'Threshold 6×8', totalMin: balanced.minutes, tss: balanced.tss })
  })

  it('yellow readiness, 1.5 h window: easy spin / endurance / intervals', () => {
    const { conservative, balanced, ambitious } = byRole(todayOptions({ scores: scores(1.5, 60) }))
    expect([conservative.kind, balanced.kind, ambitious.kind]).toEqual(['easy', 'endurance', 'hard'])
    expect(balanced).toMatchObject({ minutes: 90, zones: ['Z1', 'Z2'] }) // warm-up + cool-down in Z1
    expect(balanced.why).toBe(trainingRec(1.5, 60).desc)
  })

  it('red readiness: rest, and ambitious stays an easy spin and says why', () => {
    const { conservative, balanced, ambitious } = byRole(todayOptions({ scores: scores(4, 25) }))
    expect([conservative.kind, balanced.kind, ambitious.kind]).toEqual(['rest', 'rest', 'easy'])
    expect(ambitious.capped).toMatch(/red \(25\)/)
    expect(conservative.workout).toBeNull()
  })

  it('short windows: a 40 min gap still allows a spin; 20 min allows nothing', () => {
    const forty = byRole(todayOptions({ scores: scores(40 / 60, 80) }))
    expect(forty.balanced.kind).toBe('rest') // trainingRec: no time today
    expect(forty.ambitious).toMatchObject({ kind: 'easy', minutes: 30 })
    const twenty = byRole(todayOptions({ scores: scores(20 / 60, 80) }))
    expect(twenty.ambitious.kind).toBe('rest')
    expect(twenty.ambitious.capped).toBe('Capped by your longest free window (20 min).')
  })

  it("the window caps ambitious when one step harder doesn't fit", () => {
    const { balanced, ambitious } = byRole(todayOptions({ scores: scores(0.9, 70) })) // 54 min
    expect(balanced.kind).toBe('easy')
    expect(ambitious.kind).toBe('easy')
    expect(ambitious.capped).toMatch(/54 min/)
  })

  it('long window, green: endurance / long ride / long ride with tempo', () => {
    const { conservative, balanced, ambitious } = byRole(todayOptions({ scores: scores(4, 85) }))
    expect(balanced).toMatchObject({ kind: 'long', name: 'Long ride', minutes: 240 })
    expect(ambitious).toMatchObject({ kind: 'long', name: 'Long ride with tempo' })
    expect(ambitious.zones).toContain('Z3')
    expect(conservative).toMatchObject({ kind: 'endurance', minutes: 135 })
  })

  it('balanced always matches the advice, and no option is longer than the window or hard in the red', () => {
    for (const hours of [0.3, 0.6, 0.9, 1.2, 1.5, 1.9, 2.2, 2.8, 3.2, 5]) {
      for (const readiness of [null, 20, 40, 50, 65, 76, 90]) {
        const { options } = todayOptions({ scores: scores(hours, readiness) })
        const rec = trainingRec(hours, readiness)
        expect(options[1].kind, `${hours} h, readiness ${readiness}`).toBe(rec.kind)
        for (const o of options) expect(o.minutes).toBeLessThanOrEqual(hours * 60)
        expect(KIND_LEVEL[options[0].kind]).toBeLessThanOrEqual(KIND_LEVEL[options[1].kind])
        expect(KIND_LEVEL[options[2].kind]).toBeGreaterThanOrEqual(KIND_LEVEL[options[1].kind])
        if (readiness != null && readiness < 34) expect(options.some(o => o.kind === 'hard' || o.kind === 'long')).toBe(false)
      }
    }
  })

  it("uses today's planned workout for the option at its level", () => {
    const planned = { id: 'w9', type: 'bike', name: '4×8 threshold', totalMin: 60, tss: 75, blocks: [{ type: 'warmup', durationMin: 15, ftpPct: 60 }, { type: 'hard_easy', sets: 4, workMin: 8, restMin: 3, workFtpPct: 100, restFtpPct: 50 }] }
    const { balanced, conservative } = byRole(todayOptions({ scores: scores(2.5, 80), planned }))
    expect(balanced).toMatchObject({ planned: true, name: '4×8 threshold', minutes: 60, tss: 75, workout: null })
    expect(conservative.planned).toBe(false)
  })

  it("projects tomorrow's form from fitness and fatigue, today's rides included", () => {
    const load = { ctl: 50, atl: 60, last7Tss: 380, doneTss: 20 }
    const r = todayOptions({ scores: scores(2.5, 80), load })
    expect(r.form).toBe(-10)
    expect(r.usualWeek).toBe(350)
    const [c, b, a] = r.options
    expect(b.tomorrowTsb).toBe(Math.round(stepLoad(load, 20 + b.tss).tsb))
    expect(c.tomorrowTsb).toBeGreaterThan(b.tomorrowTsb)
    expect(b.tomorrowTsb).toBeGreaterThan(a.tomorrowTsb)
    expect(todayOptions({ scores: scores(2.5, 80) }).options[1].tomorrowTsb).toBeNull()
  })

  it('caps ambitious at the balanced day: deep form, a race in 2 days, a heavy week', () => {
    const deep = byRole(todayOptions({ scores: scores(2.5, 80), load: { ctl: 50, atl: 85, last7Tss: 300, doneTss: 0 } }))
    expect(deep.ambitious.step).toBe(deep.balanced.step)
    expect(deep.ambitious.capped).toMatch(/Form is already -35/)
    const race = byRole(todayOptions({ scores: scores(2.5, 80), race: { name: 'Tour of the Catskills', days: 1 } }))
    expect(race.ambitious.step).toBe(race.balanced.step)
    expect(race.ambitious.capped).toBe('Tour of the Catskills is in 1 day: nothing harder than the balanced day.')
    const heavy = byRole(todayOptions({ scores: scores(2.5, 80), load: { ctl: 40, atl: 45, last7Tss: 450, doneTss: 0 } }))
    expect(heavy.ambitious.capped).toMatch(/450 TSS in the last 7 days.*\(280\)/)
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
    expect(loadContext([], DAY)).toEqual({ ctl: null, atl: null, last7Tss: 0, doneTss: 0 })
  })
})
