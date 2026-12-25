import { describe, it, expect } from 'vitest'
import { checkInLine } from './checkInLine'

describe('checkInLine', () => {
  it('says there is nothing to report, with the booked hours', () => {
    expect(checkInLine({ stress: 'none' }, 16.5)).toBe('Nothing to report · 16.5 h booked')
    expect(checkInLine({}, 0)).toBe('Nothing to report')
  })
  it('names what is reported', () => {
    expect(checkInLine({ stress: 'moderate', injury: 'minor', illness: 'mild' }, 0)).toBe('Moderate stress, Minor injury, Head cold')
    expect(checkInLine({ injury: 'major', illness: 'severe' }, 0)).toBe('Major injury, Very sick')
  })
})
