import { describe, expect, it } from 'vitest'
import { addZoneSecond, zoneIndex, zoneMinutes, zoneRange, zoneSpot } from './rideZones'
import { computeZones } from '../powerZones'

const zones = computeZones(250) // Z1 0–138, Z2 139–188, Z3 189–225, Z4 226–263, Z5 264–300, Z6 301–375, Z7 376+

describe('rideZones', () => {
  it('finds the zone a number is in', () => {
    expect(zoneIndex(zones, 0)).toBe(0)
    expect(zoneIndex(zones, 138.6)).toBe(0)
    expect(zoneIndex(zones, 139)).toBe(1)
    expect(zoneIndex(zones, 250)).toBe(3)
    expect(zoneIndex(zones, 900)).toBe(6)
    expect(zoneIndex(zones, null)).toBeNull()
    expect(zoneIndex(null, 200)).toBeNull()
  })
  it('places the marker inside equal-width zones', () => {
    expect(zoneSpot(zones, 0)).toBe(0)
    expect(zoneSpot(zones, 139)).toBeCloseTo(1 / 7)
    // halfway through Z4 (226 → 264)
    expect(zoneSpot(zones, 245)).toBeCloseTo((3 + 0.5) / 7)
    // the open top zone ends at its bottom × 1.3; past it the marker stays at the end
    expect(zoneSpot(zones, 2000)).toBe(1)
  })
  it('counts seconds per zone', () => {
    let t = addZoneSecond(undefined, zones, 200)
    t = addZoneSecond(t, zones, 205)
    t = addZoneSecond(t, zones, null)
    expect(t).toEqual([0, 0, 2, 0, 0, 0, 0])
  })
  it('says ranges and minutes', () => {
    expect(zoneRange(zones[2], 'W')).toBe('189–225 W')
    expect(zoneRange(zones[6], 'W')).toBe('≥ 376 W')
    expect(zoneRange({ low: 0, high: 137 }, 'bpm')).toBe('< 138 bpm')
    expect(zoneMinutes(45)).toBe('45 s')
    expect(zoneMinutes(150)).toBe('3 min')
  })
})
