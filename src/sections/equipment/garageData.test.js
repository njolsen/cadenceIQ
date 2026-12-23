import { describe, it, expect } from 'vitest'
import { componentWear, deriveStatus, gearRides, outdoorOnly, mostWorn, garageSummary, partStatuses, garageStats } from './garageData'

describe('componentWear', () => {
  const bike = { purchasedOn: '2026-01-01', miles: 3650 }
  const today = '2027-01-01'

  it('a part installed with the bike has all its miles', () => {
    expect(componentWear({ installedWithBike: true, miles: 0 }, bike, today))
      .toMatchObject({ miles: 3650, ridden: 3650, estimated: true, installedOn: '2026-01-01', missing: null })
  })

  it('a part replaced later gets its share of the odometer, plus miles at install', () => {
    const w = componentWear({ lastReplaced: '2026-07-02', miles: 100 }, bike, today)
    expect(w.ridden).toBe(1830) // 3650 × 183 / 365
    expect(w.miles).toBe(1930)
  })

  it('says what is missing instead of guessing', () => {
    expect(componentWear({ miles: 50 }, bike, today)).toMatchObject({ miles: 50, missing: 'install date' })
    expect(componentWear({ installedWithBike: true }, { miles: 100 }, today).missing).toBe('purchase date')
    expect(componentWear({ lastReplaced: '2026-03-01' }, { purchasedOn: '2026-01-01' }, today).missing).toBe('odometer')
  })
})

describe('componentWear from linked rides (CIQ-22)', () => {
  const today = '2027-01-01'
  const bike = {
    purchasedOn: '2026-01-01', miles: 9999, stravaGearId: 'b1',
    rides: [
      { date: '2026-02-01', miles: 40, indoor: false },
      { date: '2026-08-01', miles: 30.4, indoor: false },
      { date: '2026-09-01', miles: 20.3, indoor: true },
      { date: '2027-02-01', miles: 50, indoor: false }, // after today: not counted
    ],
  }

  it('counts the real distance since install, not the odometer', () => {
    expect(componentWear({ name: 'Chain', installedWithBike: true, miles: 0 }, bike, today))
      .toMatchObject({ miles: 91, ridden: 91, indoor: 20, estimated: false, linked: true, missing: null })
    expect(componentWear({ name: 'Chain', lastReplaced: '2026-07-01', miles: 10 }, bike, today))
      .toMatchObject({ miles: 61, ridden: 51 })
  })

  it('leaves indoor rides out for tyres and brakes', () => {
    expect(componentWear({ name: 'Rear Tyre', installedWithBike: true }, bike, today))
      .toMatchObject({ ridden: 70, indoor: 20 })
    expect(componentWear({ name: 'Trainer Tyre', installedWithBike: true }, bike, today).ridden).toBe(91)
  })

  it('a linked bike needs only an install date', () => {
    expect(componentWear({ name: 'Chain', installedWithBike: true }, { ...bike, purchasedOn: '' }, today).missing)
      .toBe('purchase date')
    expect(componentWear({ name: 'Chain', lastReplaced: '2026-08-15' }, { ...bike, purchasedOn: '', miles: 0 }, today))
      .toMatchObject({ ridden: 20, missing: null })
    expect(componentWear({ name: 'Chain', lastReplaced: '2026-01-01' }, { ...bike, rides: [] }, today))
      .toMatchObject({ ridden: 0, estimated: false })
  })
})

describe('outdoorOnly', () => {
  it.each([['Rear Tyre', true], ['Front Tire', true], ['Brake Pads (disc)', true], ['Trainer Tyre', false], ['Chain', false], ['Cassette', false]])(
    '%s → %s', (name, expected) => expect(outdoorOnly({ name })).toBe(expected))
})

describe('gearRides', () => {
  it('groups rides by gear, marks indoor ones and summarises', () => {
    const rows = [
      { gear_external_id: 'b1', date: '2026-03-01', distance_m: 16093.44, sport_type: 'ride', trainer: false },
      { gear_external_id: 'b1', date: '2026-03-05', distance_m: 32186.88, sport_type: 'virtual_ride', trainer: null },
      { gear_external_id: 'b2', date: '2026-04-01', distance_m: 8046.72, sport_type: 'ride', trainer: true },
      { gear_external_id: null, date: '2026-04-02', distance_m: 1000 },
    ]
    const { byGear, summary } = gearRides(rows)
    expect(byGear.b1).toEqual([{ date: '2026-03-01', miles: 10, indoor: false }, { date: '2026-03-05', miles: 20, indoor: true }])
    expect(byGear.b2[0].indoor).toBe(true)
    expect(summary).toEqual([
      { id: 'b2', rides: 1, miles: 5, indoorMiles: 5, lastDate: '2026-04-01' },
      { id: 'b1', rides: 2, miles: 30, indoorMiles: 20, lastDate: '2026-03-05' },
    ])
  })
})

describe('deriveStatus', () => {
  it.each([[0, 1000, 'good'], [749, 1000, 'good'], [750, 1000, 'soon'], [900, 1000, 'now'], [1000, 1000, 'overdue'], [5000, 0, 'good']])(
    '%i of %i miles → %s', (miles, limit, status) => expect(deriveStatus(miles, limit)).toBe(status))
})

describe('mostWorn (CIQ-259)', () => {
  const bike = { purchasedOn: '2025-01-01', miles: 1000 }
  const part = (name, miles, limit) => ({ name, miles, limit, lastReplaced: '2026-01-01' })
  it('picks the part furthest through its limit', () => {
    expect(mostWorn(bike, [part('Chain', 1800, 2000), part('Rear tyre', 2600, 2500), part('Bar tape', 5000, null)], '2026-01-01'))
      .toEqual({ name: 'Rear tyre', pct: 104, status: 'overdue' })
  })
  it('is null when no part has a limit', () => {
    expect(mostWorn(bike, [part('Bar tape', 100, null)], '2026-01-01')).toBeNull()
    expect(mostWorn(bike, [], '2026-01-01')).toBeNull()
  })
  it('gives the status of the part it names', () => {
    expect(mostWorn(bike, [part('Chain', 1500, 2000)], '2026-01-01')).toEqual({ name: 'Chain', pct: 75, status: 'soon' })
  })
})

describe('garageSummary (CIQ-259)', () => {
  const b = type => ({ type })
  it('counts bikes, equipment and parts that need attention', () => {
    expect(garageSummary([b('Road'), b('Gravel Bike'), b('Helmet')], [{}, {}, {}])).toBe('2 bikes · 1 piece of equipment · 3 parts need attention')
  })
  it('leaves equipment out when there is none and says when all is well', () => {
    expect(garageSummary([b('Road')], [])).toBe('1 bike · nothing needs attention')
    expect(garageSummary([b('Road'), b('Shoes'), b('Helmet')], [{}])).toBe('1 bike · 2 pieces of equipment · 1 part needs attention')
  })
})

describe('garage header numbers (CIQ-268)', () => {
  const today = '2026-12-23'
  const road = { id: 'b1', type: 'Road', miles: 4000, purchasedOn: '2025-01-01' }
  const gravel = { id: 'b2', type: 'Gravel Bike', miles: 1000.4, purchasedOn: '2025-01-01' }
  const helmet = { id: 'h1', type: 'Helmet', miles: 0, purchasedOn: '2016-01-01' }
  const part = (id, miles, limit) => ({ id, name: id, miles, limit, lastReplaced: '2026-12-23' })

  it('gives each part its status and share of its limit', () => {
    expect(partStatuses(road, [part('chain', 2400, 2500), part('tape', 100, 2000), part('bell', 50, null)], today))
      .toEqual([{ id: 'chain', name: 'chain', status: 'now', pct: 96 }, { id: 'tape', name: 'tape', status: 'good', pct: 5 }, { id: 'bell', name: 'bell', status: 'good', pct: null }])
    expect(partStatuses(helmet, [part('shell', 0, null)], today)[0]).toMatchObject({ status: 'overdue', pct: null })
  })

  it('adds up the bikes, their distance and how healthy the parts are', () => {
    const stats = garageStats([road, gravel, helmet], { b1: [part('chain', 2400, 2500), part('tape', 100, 2000)], b2: [part('chain', 10, 2500)], h1: [part('shell', 0, null)] }, today)
    expect(stats).toEqual({ bikes: 2, gear: 1, miles: 5000, parts: 4, attention: 2, healthy: 50 })
    expect(garageStats([], {}, today)).toEqual({ bikes: 0, gear: 0, miles: 0, parts: 0, attention: 0, healthy: null })
  })
})
