import { describe, it, expect } from 'vitest'
import { computeZones } from './powerZones'

describe('computeZones', () => {
  it('builds 7 Coggan zones from FTP with no gaps or overlaps', () => {
    const z = computeZones(250)
    expect(z.map(x => [x.name, x.low, x.high])).toEqual([
      ['Z1', 0, 138], ['Z2', 139, 188], ['Z3', 189, 225], ['Z4', 226, 263],
      ['Z5', 264, 300], ['Z6', 301, 375], ['Z7', 376, null],
    ])
    for (let i = 1; i < z.length; i++) expect(z[i].low).toBe(z[i - 1].high + 1)
  })

  it('accepts FTP as a string', () => expect(computeZones('300')[3].high).toBe(315))

  it('has no zones without a usable FTP', () => {
    expect(computeZones(null)).toBeNull()
    expect(computeZones(0)).toBeNull()
    expect(computeZones('abc')).toBeNull()
  })
})
