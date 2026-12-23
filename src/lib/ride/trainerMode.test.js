import { describe, expect, it } from 'vitest'
import { MATCH, TRAINER, addMatchPair, clampGrade, clampLevel, gradeText, matchOffset, matchText, trainerLevel, trainerModes, virtualSpeedKmh } from './trainerMode'

describe('clampGrade / clampLevel', () => {
  it('keeps to the steps and limits', () => {
    expect(clampGrade(3.26)).toBe(3.5)
    expect(clampGrade(-40)).toBe(TRAINER.GRADE_MIN)
    expect(clampGrade(25)).toBe(TRAINER.GRADE_MAX)
    expect(clampGrade('x')).toBe(0)
    expect(clampLevel(33)).toBe(35)
    expect(clampLevel(-5)).toBe(0)
    expect(clampLevel(120)).toBe(100)
  })
})

describe('trainerModes', () => {
  it('lists what the trainer takes', () => {
    expect(trainerModes(null, true).map(m => m.key)).toEqual(['erg', 'gradient', 'resistance'])
    expect(trainerModes({ erg: true, simulation: false, resistance: true }, true).map(m => m.key)).toEqual(['erg', 'resistance'])
    expect(trainerModes({ erg: true, simulation: true, resistance: true }, false)).toEqual([])
  })
})

describe('trainerLevel', () => {
  it('maps a percent onto the trainer\'s range', () => {
    expect(trainerLevel(0)).toBe(0)
    expect(trainerLevel(50)).toBe(12.7)
    expect(trainerLevel(100)).toBe(25.4)
    expect(trainerLevel(50, { min: 1, max: 11, step: 1 })).toBe(6)
    expect(trainerLevel(100, { min: 0, max: 100, step: 1 })).toBe(25.4) // FTMS can't send more
  })
})

describe('virtualSpeedKmh', () => {
  it('is a road speed for the power, slope and weight', () => {
    const flat = virtualSpeedKmh(200, 0, 75)
    expect(flat).toBeGreaterThan(33)
    expect(flat).toBeLessThan(38)
    const climb = virtualSpeedKmh(200, 6, 75)
    expect(climb).toBeGreaterThan(9)
    expect(climb).toBeLessThan(14)
    expect(virtualSpeedKmh(200, 6, 60)).toBeGreaterThan(climb) // lighter climbs faster
    expect(virtualSpeedKmh(200, 6, null)).toBe(climb) // no weight: the default rider
    expect(virtualSpeedKmh(0, 0, 75)).toBe(0)
    expect(virtualSpeedKmh(100, -10, 75)).toBeGreaterThan(flat)
  })
})

describe('power match', () => {
  it('learns the gap while both are pedaled', () => {
    let pairs = []
    for (let i = 0; i < MATCH.MIN - 1; i++) pairs = addMatchPair(pairs, 210, 200)
    expect(matchOffset(pairs)).toBe(0) // not enough yet
    pairs = addMatchPair(pairs, 0, 200) // coasting: not kept
    pairs = addMatchPair(pairs, 212, 200)
    expect(pairs).toHaveLength(MATCH.MIN)
    expect(matchOffset(pairs)).toBe(10)
    for (let i = 0; i < 60; i++) pairs = addMatchPair(pairs, 100, 300)
    expect(pairs).toHaveLength(MATCH.WINDOW)
    expect(matchOffset(pairs)).toBe(-MATCH.MAX)
  })
  it('says what it does', () => {
    expect(matchText(10, true)).toMatch(/reads 10 W above it, so it's told more/)
    expect(matchText(-5, true)).toMatch(/5 W below/)
    expect(matchText(0, true)).toMatch(/agree/)
    expect(matchText(10, false)).toMatch(/^Off/)
  })
})

describe('gradeText', () => {
  it('signs the grade', () => {
    expect(gradeText(4)).toBe('+4.0%')
    expect(gradeText(-2.5)).toBe('-2.5%')
    expect(gradeText(0)).toBe('0.0%')
  })
})
