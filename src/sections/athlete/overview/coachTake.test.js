import { describe, it, expect } from 'vitest'
import { coachTake, takeReasons } from './coachTake'
import { todayOptions } from './todayOptions'
import { trainingRec } from './readiness'

const scores = (hours, readiness) => ({ availHours: hours, adviceReadiness: readiness, rec: trainingRec(hours, readiness) })
const plan = sets => ({
  id: 'w9', type: 'bike', name: `${sets}×12 threshold`,
  blocks: [
    { type: 'warmup', durationMin: 15, ftpPct: 60 },
    { type: 'hard_easy', sets, workMin: 12, restMin: 4, workFtpPct: 98, restFtpPct: 55 },
    { type: 'cooldown', durationMin: 10, ftpPct: 50 },
  ],
})
const load = { ctl: 50, atl: 58, last7Tss: 380, doneTss: 0 }
const hardYesterday = { rides: [{ tss: 110, tssEstimated: false }], actual: { kind: 'hard' } }

describe('coachTake', () => {
  it("trims the plan, with yesterday, the worst input and tomorrow's form as reasons", () => {
    const result = todayOptions({ scores: scores(1.5, 60), load, planned: plan(3) })
    const factors = [{ text: 'Recovery 60%', tone: 'medium' }, { text: 'HRV down 12% on your 7-day average', tone: 'bad' }]
    const t = coachTake({ result, factors, yesterday: hardYesterday })
    expect(t.sentence).toBe('Ride the plan, trimmed: 2×12 instead of 3×12.')
    expect(t.option).toBe(result.coach.option)
    expect(t.reasons[0]).toBe("Yesterday's hard session (110 TSS) still needs absorbing.")
    expect(t.reasons[1]).toBe('HRV down 12% on your 7-day average.')
    expect(t.reasons[2]).toMatch(/^Tomorrow's form -\d+ instead of -\d+ with the full plan\.$/)
  })

  it('agrees with the plan, and gives the week when one is planned', () => {
    const result = todayOptions({ scores: scores(2.5, 80), load, planned: plan(3), week: { start: '2026-12-07', doneTss: 120, plannedTss: 420, target: { tss: 420, source: 'planned', label: 'Planned' } } })
    const t = coachTake({ result, factors: [{ text: 'Recovery 80%', tone: 'good' }], yesterday: { rides: [], actual: { kind: 'rest' } } })
    expect(t).toMatchObject({ sentence: 'Ride the plan as written.', option: null, matches: 'plan' })
    expect(t.reasons).toEqual(['Yesterday was a rest day, so the legs should be fresh.', 'Recovery 80%.', 'This week: 120 of 420 TSS so far (planned).'])
  })

  it("no plan: the coach's pick, against the usual week", () => {
    const result = todayOptions({ scores: scores(1.5, 60), load })
    const t = coachTake({ result, factors: [] })
    expect(t.sentence).toBe('Go with my pick: endurance ride.')
    expect(t.reasons).toEqual(['380 TSS in the last 7 days against a usual week of 350.'])
  })

  it('red readiness: skip the plan', () => {
    const t = coachTake({ result: todayOptions({ scores: scores(2.5, 25), planned: plan(3) }) })
    expect(t.sentence).toBe('Skip the plan and take the day off.')
  })

  it('gives the week against the season plan\'s target when nothing is planned (CIQ-141)', () => {
    const week = { start: '2026-12-07', doneTss: 120, plannedTss: null, target: { tss: 495, source: 'season', label: 'Build 3' } }
    const result = todayOptions({ scores: scores(2.5, 80), load, week })
    const t = coachTake({ result, factors: [], yesterday: { rides: [], actual: { kind: 'rest' } } })
    expect(t.reasons).toContain('This week: 120 of 495 TSS so far (Build 3 target).')
  })

  // CIQ-142: a close A / B race that the plan gets you to off target.
  describe('race-day form', () => {
    const tired = priority => ({ name: 'Valley RR', days: 9, forecast: { status: 'fatigued', tsb: -12, priority, change: null } })
    const week = { start: '2026-12-07', doneTss: 120, target: { tss: 420, source: 'planned', label: 'Planned' } }
    it('is a reason for an A or B race, before the week', () => {
      const t = coachTake({ result: todayOptions({ scores: scores(2.5, 80), load, week, race: tired('A Race') }), factors: [] })
      expect(t.reasons).toContain('Valley RR in 9 days: form -12 projected, too tired: ease off earlier than the last week.')
      expect(t.reasonKinds).toContain('race')
      expect(t.reasons.some(r => r.startsWith('This week'))).toBe(false)
    })
    it('not for a C race, an on-target race or an unknown forecast', () => {
      for (const race of [tired('C Race'), { ...tired('A Race'), forecast: { status: 'good', tsb: 10, priority: 'A Race' } }, { ...tired('A Race'), forecast: { status: 'unknown', tsb: null, priority: 'A Race' } }]) {
        const t = coachTake({ result: todayOptions({ scores: scores(2.5, 80), load, week, race }), factors: [] })
        expect(t.reasonKinds).not.toContain('race')
      }
    })
  })

  it('leaves out on the timeline the reasons its steps above already say (CIQ-193)', () => {
    const take = { reasons: ['Yesterday was easy.', 'Recovery 80%.', 'This week: 120 of 420 TSS so far (planned).'], reasonKinds: ['yesterday', 'body', 'week'] }
    expect(takeReasons(take)).toEqual(['This week: 120 of 420 TSS so far (planned).'])
    expect(takeReasons({ reasons: ['Valley RR in 5 days: too tired.'], reasonKinds: ['race'] })).toEqual(['Valley RR in 5 days: too tired.'])
  })
})
