import { describe, it, expect } from 'vitest'
import { toDec, toLabel, toHHMM, gapsFromBlocks } from './dayTime'

describe('time conversions', () => {
  it('HH:MM ↔ decimal hours', () => {
    expect(toDec('07:30')).toBe(7.5)
    expect(toHHMM(6.5)).toBe('06:30')
    expect(toHHMM(toDec('21:45'))).toBe('21:45')
  })
  it('12-hour labels', () => {
    expect(toLabel(13.25)).toBe('1:15pm')
    expect(toLabel(0)).toBe('12:00am')
    expect(toLabel(12)).toBe('12:00pm')
  })
})

describe('gapsFromBlocks', () => {
  const durations = gaps => gaps.map(g => [g.start, g.end, g.duration])

  it('finds the free windows between wake, blocks and bed, largest first', () => {
    const g = gapsFromBlocks('06:00', '22:00', [{ start: '18:00', end: '19:00' }, { start: '08:00', end: '17:00' }])
    expect(durations(g)).toEqual([[19, 22, 3], [6, 8, 2], [17, 18, 1]])
  })

  it('merges overlapping blocks', () => {
    const g = gapsFromBlocks('06:00', '22:00', [{ start: '08:00', end: '12:00' }, { start: '10:00', end: '14:00' }])
    expect(durations(g)).toEqual([[14, 22, 8], [6, 8, 2]])
  })

  it('ignores gaps of 15 minutes or less and blocks that end before they start', () => {
    const g = gapsFromBlocks('06:00', '07:00', [{ start: '06:10', end: '06:50' }, { start: '09:00', end: '08:00' }])
    expect(g).toEqual([])
  })

  it('a day with no blocks is one window', () => {
    expect(durations(gapsFromBlocks('06:00', '22:00', []))).toEqual([[6, 22, 16]])
  })
})
