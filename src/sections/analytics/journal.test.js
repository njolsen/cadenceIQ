import { describe, it, expect } from 'vitest'
import { actualDay, adherence, buildJournal, journalStats, dayTarget } from './journal'

const ride = (date, min, extra = {}) => ({ date, name: `Ride ${date}`, moving_time_s: min * 60, est_tss: min, tss_estimated: false, intensity_factor: 0.7, ...extra })
const logged = (date, readiness = null, extra = {}) => ({
  date, wake: '06:00', bed: '22:00', blocks: [], stress: 'none', injury: 'none', loggedAt: `${date}T07:00:00Z`, readiness, ...extra,
})
const snap = (kind, score = 70) => ({ score, partial: false, recovery: 70, external: 70, availHours: 16, rec: { kind, label: kind } })

describe('actualDay', () => {
  it('no rides, or under 20 minutes, is rest', () => {
    expect(actualDay([]).kind).toBe('rest')
    expect(actualDay([ride('d', 19)]).kind).toBe('rest')
  })
  it('a measured ride at IF ≥ 0.84 is hard, even when long', () => {
    expect(actualDay([ride('d', 200, { intensity_factor: 0.86 })]).kind).toBe('hard')
  })
  it('an estimated ride is never hard', () => {
    expect(actualDay([ride('d', 50, { intensity_factor: 0.9, tss_estimated: true })]).kind).toBe('easy')
  })
  it('2.5 hours or more in a day is long', () => {
    expect(actualDay([ride('d', 90), ride('d', 60)]).kind).toBe('long')
  })
  it('with power: easy below IF 0.65, else endurance', () => {
    expect(actualDay([ride('d', 90, { intensity_factor: 0.6 })]).kind).toBe('easy')
    expect(actualDay([ride('d', 90, { intensity_factor: 0.7 })]).kind).toBe('endurance')
  })
  it('without power: under an hour is easy, longer is endurance', () => {
    const noPower = { intensity_factor: null, tss_estimated: true }
    expect(actualDay([ride('d', 45, noPower)]).kind).toBe('easy')
    expect(actualDay([ride('d', 75, noPower)]).kind).toBe('endurance')
  })
  it('adds up time, TSS and names', () => {
    const a = actualDay([ride('d', 30), ride('d', 40, { tss_estimated: true })])
    expect(a).toMatchObject({ seconds: 4200, tss: 70, tssEstimated: true, names: ['Ride d', 'Ride d'] })
  })
})

describe('adherence', () => {
  it.each([
    ['rest', 'rest', 'followed'], ['endurance', 'endurance', 'followed'], ['hard', 'long', 'followed'],
    ['endurance', 'easy', 'easier'], ['hard', 'rest', 'easier'],
    ['rest', 'easy', 'harder'], ['easy', 'hard', 'harder'],
  ])('advised %s, did %s → %s', (rec, did, out) => expect(adherence(rec, did)).toBe(out))
})

describe('buildJournal', () => {
  const start = '2026-12-01', end = '2026-12-05'
  it('lists days with something to show, newest first, and skips empty days', () => {
    const rows = buildJournal({
      days: [logged('2026-12-02', snap('endurance')), { ...logged('2026-12-03'), loggedAt: null }],
      recoveries: { '2026-12-04': { recovery: 55 } },
      rides: [ride('2026-12-02', 90), ride('2026-11-30', 60)],
      start, end,
    })
    expect(rows.map(r => r.date)).toEqual(['2026-12-04', '2026-12-02'])
  })
  it('uses the saved snapshot and pairs it with the ride and next morning', () => {
    const [row] = buildJournal({
      days: [logged('2026-12-02', snap('endurance', 72))],
      recoveries: { '2026-12-03': { recovery: 81 } },
      rides: [ride('2026-12-02', 90)], start, end: '2026-12-02',
    })
    expect(row.readiness).toMatchObject({ score: 72, source: 'saved', rec: { kind: 'endurance' } })
    expect(row.actual.kind).toBe('endurance')
    expect(row.adherence).toBe('followed')
    expect(row.nextRecovery).toBe(81)
  })
  it('recomputes a day logged before snapshots, with that day\'s Whoop recovery', () => {
    // recovery 40 against a typical 60 → recovery score 55; 55 × 60% + life 100 × 40% = 73
    // (no training load or plan saved with it);
    // ≥3h window, < 75 → endurance 2–3h
    const [row] = buildJournal({
      days: [logged('2026-12-02')], recoveries: { '2026-12-02': { recovery: 40 } },
      rides: [], start, end: '2026-12-02',
    })
    expect(row.readiness).toMatchObject({ score: 73, external: 100, recovery: 40, partial: false, source: 'recomputed' })
    expect(row.readiness.rec.kind).toBe('endurance')
    expect(row.adherence).toBe('easier')
  })
  it('judges a day against the option picked (CIQ-79), or the advice when none was picked', () => {
    const choice = { option: 'ambitious', kind: 'hard', label: 'Threshold 5×8 at 100%' }
    const days = [logged('2026-12-02', snap('endurance'), { choice }), logged('2026-12-03', snap('endurance'))]
    const rides = [ride('2026-12-02', 90), ride('2026-12-03', 90)]
    const [dec3, dec2] = buildJournal({ days, rides, start, end: '2026-12-03' })
    expect(dec2.target).toEqual({ kind: 'hard', label: 'Threshold 5×8 at 100%', option: 'ambitious' })
    expect(dec2.adherence).toBe('easier') // endurance done, hard picked
    expect(dec3.target).toEqual({ kind: 'endurance', label: 'endurance', option: null })
    expect(dec3.adherence).toBe('followed')
  })
  it('a saved snapshot counts without a log (CIQ-122)', () => {
    const [row] = buildJournal({ days: [{ ...logged('2026-12-02', snap('endurance')), loggedAt: null }], rides: [ride('2026-12-02', 90)], start, end: '2026-12-02' })
    expect(row.readiness).toMatchObject({ score: 70, source: 'saved' })
    expect(row.adherence).toBe('followed')
  })
  it('a day with no snapshot and no log has no readiness or adherence', () => {
    const [row] = buildJournal({ days: [], rides: [ride('2026-12-02', 60)], start, end: '2026-12-02' })
    expect(row).toMatchObject({ readiness: null, target: null, adherence: null })
  })
})

describe('journalStats', () => {
  const rows = [
    { date: '2026-12-05', adherence: 'harder', readiness: { score: 90 }, nextRecovery: null }, // today: left out
    { date: '2026-12-04', adherence: 'followed', readiness: { score: 80 }, nextRecovery: 70 },
    { date: '2026-12-03', adherence: 'followed', readiness: { score: 60 }, nextRecovery: 60 },
    { date: '2026-12-02', adherence: 'harder', readiness: { score: 40 }, nextRecovery: 30 },
    { date: '2026-12-01', adherence: null, readiness: null, nextRecovery: 50 },
  ]
  it('counts logged days before today and averages next-morning recovery per group', () => {
    expect(journalStats(rows, '2026-12-05')).toEqual({
      logged: 3, followed: 2, easier: 0, harder: 1, followedPct: 67, avgReadiness: 60,
      nextRecovery: { followed: 65, easier: null, harder: 30 }, outcomeDays: 3,
    })
  })
  it('no logged days → nulls, not zeros', () => {
    expect(journalStats([], '2026-12-05')).toMatchObject({ logged: 0, followedPct: null, avgReadiness: null })
  })
})

describe('dayTarget', () => {
  it("judges a day against the pick, new keys and pre-CIQ-83 ones alike, else the advice", () => {
    const readiness = snap('hard')
    expect(dayTarget(readiness, { option: 'coach', kind: 'hard', label: '2×12 threshold' })).toEqual({ kind: 'hard', label: '2×12 threshold', option: 'coach' })
    expect(dayTarget(readiness, { option: 'conservative', kind: 'endurance', label: 'Endurance ride' })).toMatchObject({ kind: 'endurance', option: 'conservative' })
    expect(dayTarget(readiness, null)).toEqual({ kind: 'hard', label: 'hard', option: null })
    expect(dayTarget(null, { option: 'push', kind: 'hard' })).toBeNull()
  })
})

describe('planNotes (CIQ-182)', () => {
  it('shows the plan as written next to the plan as adjusted, and judges a day off against rest', async () => {
    const { planNotes } = await import('./journal')
    const item = { id: 'k', type: 'bike', name: 'Threshold', keySession: true }
    const timeOffPlan = {
      status: { '2026-12-02': 'off', '2026-12-03': 'easy' },
      changes: [
        { date: '2026-12-02', type: 'cleared', item },
        { date: '2026-12-02', type: 'moved', item, to: '2026-12-06' },
        { date: '2026-12-03', type: 'eased', item: { ...item, name: 'VO2' }, eased: { name: 'Easy spin' } },
      ],
    }
    const notes = planNotes(timeOffPlan)
    expect(notes['2026-12-02']).toEqual({ status: 'off', label: 'Time off', changes: ['Threshold cleared', 'Threshold moved to Dec 6'] })
    expect(notes['2026-12-06'].changes).toEqual(['Threshold moved here from Dec 2'])
    expect(notes['2026-12-03'].changes).toEqual(['VO2 → Easy spin'])
    const rows = buildJournal({ days: [], rides: [], start: '2026-12-01', end: '2026-12-03', timeOffPlan })
    expect(rows.find(r => r.date === '2026-12-02').timeOff.label).toBe('Time off')
    expect(rows.find(r => r.date === '2026-12-02')).toMatchObject({ target: null, adherence: null }) // not scored: nothing to judge
    const snap = { score: 20, rec: { kind: 'hard', label: 'Threshold' } }
    const [scored] = buildJournal({ days: [{ date: '2026-12-02', readiness: snap }], rides: [], start: '2026-12-02', end: '2026-12-02', timeOffPlan })
    expect(scored).toMatchObject({ target: { kind: 'rest', label: 'Time off' }, adherence: 'followed' })
  })
})
