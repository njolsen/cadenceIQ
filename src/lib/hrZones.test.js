import { describe, expect, it } from 'vitest'
import { cleanHr, hrError, hrZones } from './hrZones'

describe('hrZones', () => {
  it('uses threshold heart rate when there is one (Friel)', () => {
    const { basis, zones } = hrZones({ thresholdHr: 170, maxHr: 190 })
    expect(basis).toBe('threshold')
    expect(zones.map(z => [z.name, z.low, z.high])).toEqual([
      ['Z1', 0, 137], ['Z2', 138, 152], ['Z3', 153, 159], ['Z4', 160, 169], ['Z5', 170, null],
    ])
  })
  it('falls back to max heart rate', () => {
    const { basis, zones } = hrZones({ maxHr: 190 })
    expect(basis).toBe('max')
    expect(zones.map(z => z.low)).toEqual([0, 114, 133, 152, 171])
  })
  it('gives nothing without a number, or with a typo', () => {
    expect(hrZones({})).toBeNull()
    expect(hrZones({ thresholdHr: 40 })).toBeNull()
  })
  it('cleans what is typed', () => {
    expect(cleanHr('171.4')).toBe(171)
    expect(cleanHr('')).toBeNull()
    expect(cleanHr(300)).toBeNull()
    expect(hrError('300')).toMatch(/between 100 and 230/)
    expect(hrError('')).toBeNull()
  })
})
