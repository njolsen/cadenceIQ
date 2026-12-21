import { describe, it, expect } from 'vitest'
import { episodesFrom, statusOn, dayStatus, adjustPlan, easedSession, blockEnd, choiceLimit, currentEpisodes, calendarNotes } from './planAdjust'
import { stillOff, feelingBetter, needsCheckIn, timeOffEnd, answersPatch } from './timeOff'

const bike = (id, name, blocks, extra = {}) => ({ id, type: 'bike', name, blocks, planId: 'p1', ...extra })
const steady = (m, pct) => ({ id: `b${m}${pct}`, type: 'recovery', durationMin: m, ftpPct: pct })
const intervals = { id: 'i', type: 'hard_easy', sets: 4, workMin: 8, restMin: 4, workFtpPct: 100, restFtpPct: 55 }
const hard = (id, extra) => bike(id, 'Threshold 4×8', [steady(15, 60), intervals, steady(10, 50)], extra)
const endurance = id => bike(id, 'Endurance', [steady(60, 70)])

// Very sick on Mon Dec 14 2026, 4 days off: Dec 14–17, then 2 ease-back days (18 easy, 19 steady).
const sick = { kind: 'illness', days: 4, mode: 'off', reason: 'x', from: '2026-12-14', answers: {} }
const saved = rec => [{ date: rec.from, timeOff: { [rec.kind]: rec } }]

describe('episodes and status', () => {
  it('turns saved time off into off days and an ease-back of half the days missed', () => {
    const [ep] = episodesFrom(saved(sick))
    expect(ep).toMatchObject({ from: '2026-12-14', end: '2026-12-17', easeDays: 2, easeEnd: '2026-12-19' })
    expect(['2026-12-13', '2026-12-14', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map(d => statusOn(ep, d)))
      .toEqual([null, 'off', 'off', 'easy', 'steady', null])
  })
  it('caps the ease-back at a week and gives easy-mode time off none', () => {
    expect(episodesFrom(saved({ ...sick, days: 21 }))[0].easeDays).toBe(7)
    const [stress] = episodesFrom(saved({ kind: 'stress', days: 5, mode: 'easy', from: '2026-12-14' }))
    expect(stress.easeDays).toBe(0)
    expect(statusOn(stress, '2026-12-15')).toBe('easy')
  })
  it('lets a newer time off of the same kind take over from its first day', () => {
    const eps = episodesFrom([...saved(sick), ...saved({ ...sick, from: '2026-12-16', days: 6 })])
    expect(eps.map(e => [e.from, e.end])).toEqual([['2026-12-14', '2026-12-15'], ['2026-12-16', '2026-12-21']])
  })
  it('takes the strictest status and leaves undone time off out', () => {
    const eps = episodesFrom([...saved(sick), ...saved({ kind: 'stress', days: 10, mode: 'easy', from: '2026-12-12' })])
    expect(dayStatus(eps, '2026-12-15').status).toBe('off')
    expect(dayStatus(eps, '2026-12-19').status).toBe('easy')
    expect(dayStatus(episodesFrom(saved({ ...sick, undone: true })), '2026-12-15')).toBeNull()
  })
  it('limits today\'s choices while easing back', () => {
    expect(choiceLimit('easy').max).toBe(1)
    expect(choiceLimit('steady').max).toBe(2)
    expect(choiceLimit(null)).toBeNull()
  })
  it('shows the time off until its ease-back is over', () => {
    const eps = episodesFrom(saved(sick))
    expect(currentEpisodes(eps, '2026-12-19')).toHaveLength(1)
    expect(currentEpisodes(eps, '2026-12-20')).toHaveLength(0)
  })
})

describe('the morning check-in', () => {
  it('asks from the day after the start to the day after the end, once a day', () => {
    expect(needsCheckIn(sick, '2026-12-14')).toBe(false)
    expect(needsCheckIn(sick, '2026-12-15')).toBe(true)
    expect(needsCheckIn(sick, '2026-12-18')).toBe(true)
    expect(needsCheckIn(sick, '2026-12-19')).toBe(false)
    expect(needsCheckIn(stillOff(sick, '2026-12-15'), '2026-12-15')).toBe(false)
  })
  it('still not right runs through tomorrow at least; feeling better ends it yesterday', () => {
    expect(timeOffEnd(stillOff(sick, '2026-12-15'))).toBe('2026-12-17')
    expect(timeOffEnd(stillOff(sick, '2026-12-17'))).toBe('2026-12-18')
    const better = feelingBetter(sick, '2026-12-16')
    expect(timeOffEnd(better)).toBe('2026-12-15')
    expect(better.checks).toEqual({ '2026-12-16': 'better' })
    expect(episodesFrom(saved(better))[0]).toMatchObject({ end: '2026-12-15', easeEnd: '2026-12-16' })
  })
  it('keeps Undo and race decisions when the answers change', () => {
    const day = { date: '2026-12-14', timeOff: { illness: { ...sick, undone: true, races: { r1: 'keep' } } } }
    const rec = answersPatch(day, 'illness', { fever: 'yes' }, '2026-12-14').timeOff.illness
    expect(rec).toMatchObject({ days: 7, undone: true, races: { r1: 'keep' } })
  })
})

describe('adjustPlan', () => {
  const workouts = {
    '2026-12-15': [hard('k1', { keySession: true }), { id: 'g', type: 'gym', name: 'Gym' }, { id: 'n', type: 'plan', name: 'Travel' }],
    '2026-12-16': [endurance('e1')],
    '2026-12-18': [hard('h2')],
    '2026-12-19': [hard('h3')],
    '2026-12-21': [endurance('e2')],
  }
  const today = '2026-12-15'

  it('clears off days, eases the way back and leaves the plan as written outside', () => {
    const res = adjustPlan({ workouts, episodes: episodesFrom(saved(sick)), today })
    expect(res.workouts['2026-12-15'].map(i => i.id)).toEqual(['n'])
    expect(res.workouts['2026-12-16']).toEqual([])
    expect(res.workouts['2026-12-18'][0]).toMatchObject({ id: 'h2', name: 'Easy spin', totalMin: 60, adjusted: { status: 'easy', was: 'Threshold 4×8' } })
    expect(res.workouts['2026-12-19'][0]).toMatchObject({ id: 'h3', name: 'Endurance ride', adjusted: { status: 'steady' } })
    expect(res.workouts['2026-12-21']).toBe(workouts['2026-12-21'])
    expect(res.status['2026-12-17']).toBe('off')
    expect(workouts['2026-12-15']).toHaveLength(3) // the plan itself is never changed
  })
  it('moves a missed key session to the first free day after the ease-back', () => {
    const res = adjustPlan({ workouts, episodes: episodesFrom(saved(sick)), today })
    const moved = res.changes.find(c => c.type === 'moved')
    expect(moved).toMatchObject({ date: '2026-12-15', to: '2026-12-20' })
    expect(res.workouts['2026-12-20'][0]).toMatchObject({ id: 'moved-k1', keySession: true, adjusted: { status: 'moved', from: '2026-12-15' } })
  })
  it('drops a key session with no room before the next race, and calls the race out', () => {
    const races = [{ id: 'r1', name: 'Valley RR', date: '2026-12-21', priority: 'A Race' }]
    const res = adjustPlan({ workouts, episodes: episodesFrom(saved(sick)), races, today })
    expect(res.changes.find(c => c.type === 'dropped')).toMatchObject({ date: '2026-12-15', note: 'No free day for it before Valley RR.' })
    expect(res.races).toEqual([expect.objectContaining({ race: races[0], when: 'after', choice: null })])
  })
  it('a skipped race no longer holds a key session back', () => {
    const races = [{ id: 'r1', name: 'Valley RR', date: '2026-12-21', priority: 'A Race' }]
    const skip = adjustPlan({ workouts, episodes: episodesFrom(saved({ ...sick, races: { r1: 'skip' } })), races, today })
    expect(skip.races[0].choice).toBe('skip')
    expect(skip.changes.find(c => c.type === 'moved')?.to).toBe('2026-12-20')
  })
  it('stops at the end of the plan block', () => {
    const plan = { startDate: '2026-11-30', phases: [{ name: 'Base', startWeek: 1, endWeek: 3 }, { name: 'Build', startWeek: 4, endWeek: 8 }] }
    expect(blockEnd(plan, '2026-12-15')).toEqual({ date: '2026-12-20', name: 'Base' })
    const busy = { ...workouts, '2026-12-20': [endurance('e3')] }
    const res = adjustPlan({ workouts: busy, episodes: episodesFrom(saved(sick)), trainingPlan: plan, today })
    expect(res.changes.find(c => c.type === 'dropped').note).toBe('No free day for it before the end of Base.')
  })
  it('Undo puts the plan back as written', () => {
    const res = adjustPlan({ workouts, episodes: episodesFrom(saved({ ...sick, undone: true })), today })
    expect(res.workouts).toEqual(workouts)
    expect(res.changes).toEqual([])
  })
  it('keeps an easy session on a steady day', () => {
    expect(easedSession(endurance('e'), 'steady')).toBeNull()
    expect(easedSession(endurance('e'), 'easy').totalMin).toBe(60)
  })
  it('leaves PT and mobility sessions on an off day (CIQ-214)', () => {
    const withPt = { ...workouts, '2026-12-15': [...workouts['2026-12-15'], { id: 'pt', type: 'mobility', name: 'Hip mobility' }] }
    const res = adjustPlan({ workouts: withPt, episodes: episodesFrom(saved(sick)), today })
    expect(res.workouts['2026-12-15'].map(i => i.id)).toEqual(['n', 'pt'])
  })
  it('marks the calendar: cleared, eased and moved-in sessions', () => {
    const notes = calendarNotes(adjustPlan({ workouts, episodes: episodesFrom(saved(sick)), today }))
    expect(notes['2026-12-15']).toMatchObject({ status: 'off', cleared: ['k1', 'g'] })
    expect(notes['2026-12-18']).toMatchObject({ status: 'easy', eased: { h2: expect.objectContaining({ name: 'Easy spin' }) } })
    expect(notes['2026-12-20']).toMatchObject({ status: null, movedIn: ['Threshold 4×8'] })
  })
})
