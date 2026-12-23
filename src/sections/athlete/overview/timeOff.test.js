import { describe, it, expect } from 'vitest'
import { estimateTimeOff, timeOffRecord, timeOffEnd, questionsFor, cleanAnswers, isSevere, levelPatch, answersPatch, longestTimeOff, MIN_DAYS, offersTimeOff, suggestTimeOff, chosenPatch, declinePatch, withDays, withMode, totalDays, MAX_DAYS } from './timeOff'

describe('time off for severe stress, illness or injury (CIQ-181)', () => {
  it('asks only at the most severe level', () => {
    expect(isSevere('illness', 'severe')).toBe(true)
    expect(isSevere('illness', 'sick')).toBe(false)
    expect(isSevere('injury', 'major')).toBe(false)
    expect(isSevere('stress', 'severe')).toBe(true)
  })

  it('illness: a fever means a week, a head cold less, minus the days gone by', () => {
    expect(estimateTimeOff('illness', { fever: 'yes' })).toMatchObject({ days: 7, mode: 'off' })
    expect(estimateTimeOff('illness', { where: 'above', fever: 'no' }).days).toBe(3)
    expect(estimateTimeOff('illness', { where: 'below', fever: 'no', daysSoFar: '2' })).toMatchObject({ days: 3 })
    expect(estimateTimeOff('illness', { fever: 'yes', daysSoFar: '3' }).reason).toMatch(/3 days already gone/)
    expect(estimateTimeOff('illness', { where: 'above', daysSoFar: '3' }).days).toBe(MIN_DAYS)
    // No answers: the cautious side (below the neck).
    expect(estimateTimeOff('illness', {}).days).toBe(5)
  })

  it('injury: off the bike unless easy riding is fine or a professional cleared it', () => {
    expect(estimateTimeOff('injury', { ride: 'no', walk: 'no' })).toMatchObject({ days: 21, mode: 'off' })
    expect(estimateTimeOff('injury', { ride: 'no', walk: 'yes' })).toMatchObject({ days: 14, mode: 'off' })
    expect(estimateTimeOff('injury', { ride: 'easy' })).toMatchObject({ days: 7, mode: 'easy' })
    expect(estimateTimeOff('injury', { ride: 'no', cleared: 'yes' })).toMatchObject({ days: 3, mode: 'easy' })
    expect(estimateTimeOff('injury', {}).reason).toMatch(/see a professional/)
  })

  it('stress: easy riding for as long as it lasts', () => {
    expect(estimateTimeOff('stress', { howLong: 'week' })).toMatchObject({ days: 5, mode: 'easy' })
    expect(estimateTimeOff('stress', {}).days).toBe(3)
    expect(estimateTimeOff('nothing', {})).toBeNull()
  })

  it('asks whether you can walk only when you can\'t ride', () => {
    expect(questionsFor('injury', { ride: 'easy' }).map(q => q.key)).not.toContain('walk')
    expect(questionsFor('injury', { ride: 'no' }).map(q => q.key)).toContain('walk')
  })

  it('saves only known answers, with the start and an end date', () => {
    expect(cleanAnswers('illness', { fever: 'yes', where: 'nope', extra: 1 })).toEqual({ fever: 'yes' })
    const rec = timeOffRecord('illness', { fever: 'yes' }, '2026-12-30')
    expect(rec).toMatchObject({ kind: 'illness', days: 7, from: '2026-12-30', answers: { fever: 'yes' } })
    expect(timeOffEnd(rec)).toBe('2027-01-05')
    expect(timeOffEnd(null)).toBeNull()
  })

  it('keeps one record per item and drops it when the level comes down', () => {
    let day = { illness: 'severe', timeOff: null }
    day = { ...day, ...answersPatch(day, 'illness', { fever: 'yes' }, '2026-12-17') }
    day = { ...day, injury: 'severe', ...answersPatch(day, 'injury', { ride: 'no', walk: 'yes' }, '2026-12-17') }
    expect(Object.keys(day.timeOff)).toEqual(['illness', 'injury'])
    expect(longestTimeOff(day)).toMatchObject({ kind: 'injury', days: 14 })
    expect(levelPatch(day, 'injury', 'severe')).toEqual({ injury: 'severe' })
    expect(levelPatch(day, 'injury', 'none')).toEqual({ injury: 'none', timeOff: { illness: day.timeOff.illness } })
    expect(levelPatch({ timeOff: { illness: {} } }, 'illness', 'none')).toEqual({ illness: 'none', timeOff: null })
    expect(longestTimeOff({})).toBeNull()
    // Skipped questions still give an estimate, from the cautious side.
    expect(answersPatch({}, 'stress', null, '2026-12-17').timeOff.stress).toMatchObject({ days: 3, answers: {} })
  })
})

describe('the rider sets the days off (CIQ-266)', () => {
  it('offers time off from Sick, a minor injury and severe stress up', () => {
    expect(offersTimeOff('illness', 'mild')).toBe(false)
    expect(offersTimeOff('illness', 'sick')).toBe(true)
    expect(offersTimeOff('illness', 'severe')).toBe(true)
    expect(offersTimeOff('injury', 'minor')).toBe(true)
    expect(offersTimeOff('stress', 'moderate')).toBe(false)
    expect(offersTimeOff('stress', 'severe')).toBe(true)
  })

  it('starts the counter small for the lighter levels, from the answers once given', () => {
    expect(suggestTimeOff('illness', 'sick')).toEqual({ days: 3, mode: 'off' })
    expect(suggestTimeOff('injury', 'minor')).toEqual({ days: 7, mode: 'easy' })
    expect(suggestTimeOff('illness', 'severe')).toEqual({ days: 5, mode: 'off' })
    expect(suggestTimeOff('illness', 'sick', { fever: 'yes' })).toEqual({ days: 7, mode: 'off' })
    expect(suggestTimeOff('stress', 'severe')).toEqual({ days: 3, mode: 'easy' })
  })

  it('saves the days and mode the rider picked, within 1 to MAX_DAYS, keeping Undo and races', () => {
    const day = { timeOff: { illness: { days: 5, from: '2026-12-20', undone: true, races: { r1: 'skip' }, endsOn: '2026-12-30' } } }
    const rec = chosenPatch(day, 'illness', { days: 4, mode: 'off' }, '2026-12-20').timeOff.illness
    expect(rec).toMatchObject({ days: 4, mode: 'off', from: '2026-12-20', chosen: true, undone: true, races: { r1: 'skip' } })
    expect(rec.endsOn).toBeUndefined()
    expect(timeOffEnd(rec)).toBe('2026-12-23')
    expect(rec.reason).toBe('You set 4 days off training.')
    expect(chosenPatch({}, 'injury', { days: 99, mode: 'easy' }, '2026-12-20').timeOff.injury).toMatchObject({ days: MAX_DAYS, mode: 'easy' })
    expect(chosenPatch({}, 'injury', { days: 0 }, '2026-12-20').timeOff.injury.days).toBe(1)
  })

  it('a declined time off is kept but plans nothing', () => {
    const rec = declinePatch({}, 'illness', '2026-12-20').timeOff.illness
    expect(rec).toEqual({ kind: 'illness', declined: true, from: '2026-12-20' })
    expect(timeOffEnd(rec)).toBeNull()
  })

  it('changes the days later, never ending before yesterday', () => {
    const rec = { kind: 'illness', days: 5, mode: 'off', from: '2026-12-20', endsOn: '2026-12-26' }
    expect(totalDays(rec)).toBe(7)
    expect(withDays(rec, 8, '2026-12-23')).toMatchObject({ days: 8 })
    expect(timeOffEnd(withDays(rec, 8, '2026-12-23'))).toBe('2026-12-27')
    // Today is Dec 23: the shortest is 3 days, so the time off ended yesterday.
    expect(withDays(rec, 1, '2026-12-23').days).toBe(3)
    expect(withMode(rec, 'easy')).toMatchObject({ mode: 'easy', reason: 'You set 7 days of easy riding only.' })
  })

  it('keeps time off at Sick and a minor injury, drops it below', () => {
    const day = { timeOff: { illness: { days: 3 } } }
    expect(levelPatch(day, 'illness', 'sick')).toEqual({ illness: 'sick' })
    expect(levelPatch(day, 'illness', 'mild')).toEqual({ illness: 'mild', timeOff: null })
  })
})
