import { describe, it, expect } from 'vitest'
import { estimateTimeOff, timeOffRecord, timeOffEnd, questionsFor, cleanAnswers, isSevere, levelPatch, answersPatch, longestTimeOff, MIN_DAYS } from './timeOff'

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
    expect(levelPatch(day, 'injury', 'minor')).toEqual({ injury: 'minor', timeOff: { illness: day.timeOff.illness } })
    expect(levelPatch({ timeOff: { illness: {} } }, 'illness', 'none')).toEqual({ illness: 'none', timeOff: null })
    expect(longestTimeOff({})).toBeNull()
    // Skipped questions still give an estimate, from the cautious side.
    expect(answersPatch({}, 'stress', null, '2026-12-17').timeOff.stress).toMatchObject({ days: 3, answers: {} })
  })
})
