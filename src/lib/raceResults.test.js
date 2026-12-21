import { describe, expect, it } from 'vitest'
import { cleanResult, formatRaceTime, ordinal, parseRaceTime, resultText, resultTone, splitRaces } from './raceResults'

describe('race times', () => {
  it('reads h:mm:ss, mm:ss and seconds', () => {
    expect(parseRaceTime('1:52:07')).toBe(6727)
    expect(parseRaceTime('52:07')).toBe(3127)
    expect(parseRaceTime('95')).toBe(95)
    expect(parseRaceTime('1:75:00')).toBeNull()
    expect(parseRaceTime('fast')).toBeNull()
    expect(parseRaceTime('')).toBeNull()
  })
  it('writes them back', () => {
    expect(formatRaceTime(6727)).toBe('1:52:07')
    expect(formatRaceTime(3127)).toBe('52:07')
    expect(formatRaceTime(NaN)).toBe('')
  })
})

describe('cleanResult', () => {
  it('keeps only valid values', () => {
    expect(cleanResult({ place: '3', field: '42', timeS: 6727, note: ' windy ' })).toEqual({ place: 3, field: 42, timeS: 6727, note: 'windy' })
    expect(cleanResult({ place: 0, field: -1, timeS: -5, note: ' ' })).toBeNull()
    expect(cleanResult(null)).toBeNull()
  })
  it('drops a field smaller than the place', () => {
    expect(cleanResult({ place: 12, field: 10 })).toEqual({ place: 12, field: null, timeS: null, note: null })
  })
})

describe('resultText', () => {
  it('says what is known', () => {
    expect(resultText({ place: 3, field: 42, timeS: 6727 })).toBe('3rd of 42 · 1:52:07')
    expect(resultText({ place: 11 })).toBe('11th')
    expect(resultText({ field: 40 })).toBe('Field of 40')
    expect(resultText({ note: 'DNF, flat' })).toBe('')
    expect(resultText(null)).toBe('')
  })
  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 112].map(ordinal))
      .toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '112th'])
  })
})

describe('resultTone', () => {
  it('marks podiums and the top tenth', () => {
    expect(resultTone({ place: 2 })).toBe('podium')
    expect(resultTone({ place: 5, field: 60 })).toBe('top')
    expect(resultTone({ place: 20, field: 60 })).toBe('none')
    expect(resultTone({ note: 'x' })).toBe('none')
  })
})

it('splits races into past and upcoming', () => {
  const races = [{ date: '2026-12-01' }, { date: '2027-01-05' }, { date: '2026-11-01' }, { date: '2026-12-13' }]
  const { past, upcoming } = splitRaces(races, '2026-12-13')
  expect(past.map(r => r.date)).toEqual(['2026-12-01', '2026-11-01'])
  expect(upcoming.map(r => r.date)).toEqual(['2026-12-13', '2027-01-05'])
})
