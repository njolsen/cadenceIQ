import { describe, expect, it } from 'vitest'
import { cleanHr, cleanHrCuts, hrCutsError, hrError, hrZones, zonesFromCuts } from './hrZones'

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
  it('uses the rider\'s own zones over the worked-out ones', () => {
    const { basis, zones } = hrZones({ thresholdHr: 170, hrZoneCuts: [120, 140, 155, 168] })
    expect(basis).toBe('own')
    expect(zones.map(z => [z.low, z.high])).toEqual([[0, 119], [120, 139], [140, 154], [155, 167], [168, null]])
    expect(hrZones({ hrZoneCuts: [120, 140, 155, 168] }).basis).toBe('own')
  })
  it('refuses zones that are unfinished, out of order or out of range', () => {
    expect(cleanHrCuts(['120', '140', '155', '168'])).toEqual([120, 140, 155, 168])
    for (const cuts of [[120, '', 155, 168], [120, 120, 155, 168], [40, 140, 155, 168], [120, 140, 155, 250], [120, 140]]) {
      expect(cleanHrCuts(cuts)).toBeNull()
      expect(hrCutsError(cuts)).toMatch(/each higher/)
    }
    expect(hrCutsError(null)).toBeNull()
    expect(zonesFromCuts([120, '', 155, 168])[1].high).toBe('')
  })
})
