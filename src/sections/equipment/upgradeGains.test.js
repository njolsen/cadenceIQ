import { describe, it, expect } from 'vitest'
import { equipmentChanges, speedIn } from './upgradeGains.js'

const garage = {
  bikes: [
    { id: 'b1', name: 'Tarmac', purchasedOn: '2025-03-01', stravaGearId: 'g1' },
    { id: 'b2', name: 'Gravel', purchasedOn: '', stravaGearId: null },
  ],
  components: {
    b1: [
      { id: 'c1', name: 'Wheelset', lastReplaced: '2026-10-01', installedWithBike: false },
      { id: 'c2', name: 'Chain', lastReplaced: '2025-03-01', installedWithBike: true },
      { id: 'c3', name: 'Tyres', lastReplaced: '', installedWithBike: false },
    ],
    b2: [{ id: 'c4', name: 'Tyres', lastReplaced: '2026-11-01', installedWithBike: false }],
  },
  fits: { b1: [{ id: 'f1', fitDate: '2026-09-10', fitter: 'Ana' }] },
}

describe('equipmentChanges', () => {
  it('lists dated parts, fits and bikes newest first, leaving out parts that came with the bike', () => {
    const list = equipmentChanges(garage)
    expect(list.map(c => c.id)).toEqual(['part:c4', 'part:c1', 'fit:f1', 'bike:b1'])
    expect(list.find(c => c.id === 'fit:f1').label).toBe('Bike fit on Tarmac (Ana)')
    expect(list.find(c => c.id === 'part:c4').linked).toBe(false)
  })
})

describe('speedIn', () => {
  it('shows mph unless the profile is metric', () => {
    expect(speedIn(32.18688, 'imperial')).toBeCloseTo(20, 5)
    expect(speedIn(30, 'metric')).toBe(30)
    expect(speedIn(null, 'metric')).toBeNull()
  })
})
