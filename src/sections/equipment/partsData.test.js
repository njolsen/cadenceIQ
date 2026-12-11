import { describe, it, expect } from 'vitest'
import { buildCost, slotChoices, slotParts, fitsSlot, money, moneyRange, BUILD_TEMPLATES, PRICE_RANGE } from './partsData'
import { BIKE_TYPES } from './garageData'

const build = { id: 'b1', name: 'Climber', bikeType: 'Road', budget: 6000, slots: ['Frameset', 'Groupset', 'Wheels', 'Bar Tape'] }
const parts = [
  { id: 'p1', name: 'Aethos frameset', type: 'Frameset', status: 'wishlist', price: 3500, buildId: 'b1', buildSlot: 'Frameset' },
  { id: 'p2', name: 'Ultegra Di2', type: 'Groupset', status: 'owned', price: 1800, buildId: 'b1', buildSlot: 'Groupset' },
  { id: 'p3', name: 'Spare wheels', type: 'Wheels', status: 'owned', price: null, buildId: null, buildSlot: null },
  { id: 'p4', name: 'Old frame', type: 'Frame', status: 'owned', price: 400, buildId: 'b2', buildSlot: 'Frameset' },
]

describe('build templates', () => {
  it('has a template for every bike type, with a price range for each slot', () => {
    for (const type of BIKE_TYPES) {
      expect(BUILD_TEMPLATES[type]).toBeTruthy()
      for (const slot of BUILD_TEMPLATES[type]) expect(PRICE_RANGE[slot]).toHaveLength(2)
    }
  })
})

describe('slots', () => {
  it('lets a frame fill a frameset slot', () => {
    expect(fitsSlot({ type: 'Frame' }, 'Frameset')).toBe(true)
    expect(fitsSlot({ type: 'Wheels' }, 'Frameset')).toBe(false)
  })
  it('offers parts of the right type that no other slot holds', () => {
    expect(slotChoices(build, 'Frameset', parts).map(p => p.id)).toEqual(['p1'])
    expect(slotChoices(build, 'Wheels', parts).map(p => p.id)).toEqual(['p3'])
  })
  it('ignores a part whose slot is no longer in the build', () => {
    expect(Object.keys(slotParts({ ...build, slots: ['Groupset'] }, parts))).toEqual(['Groupset'])
  })
})

describe('buildCost', () => {
  it('adds owned, wishlist and estimated empty slots', () => {
    const c = buildCost(build, parts)
    expect(c.spent).toBe(1800)
    expect(c.toBuy).toBe(3500)
    expect([c.estLow, c.estHigh]).toEqual([400 + 15, 4000 + 60]) // Wheels + Bar Tape empty
    expect([c.low, c.high]).toEqual([5715, 9360])
    expect(c.fit).toBe('maybe')
    expect([c.filled, c.open]).toEqual([2, 2])
  })
  it('says under or over budget only when the whole range is', () => {
    expect(buildCost({ ...build, budget: 10000 }, parts).fit).toBe('under')
    expect(buildCost({ ...build, budget: 5000 }, parts).fit).toBe('over')
    expect(buildCost({ ...build, budget: null }, parts).fit).toBeNull()
  })
  it('estimates an unpriced part from its type, and lists slots with no estimate', () => {
    const c = buildCost({ ...build, slots: ['Wheels', 'Bottle cages'] }, [{ ...parts[2], buildId: 'b1', buildSlot: 'Wheels' }])
    expect([c.estLow, c.estHigh]).toEqual(PRICE_RANGE.Wheels)
    expect(c.unknown).toEqual(['Bottle cages'])
  })
})

describe('money', () => {
  it('formats whole dollars and ranges', () => {
    expect(money(1234.5)).toBe('$1,235')
    expect(money(null)).toBe('—')
    expect(moneyRange(10, 10)).toBe('$10')
    expect(moneyRange(10, 25)).toBe('$10–$25')
  })
})
