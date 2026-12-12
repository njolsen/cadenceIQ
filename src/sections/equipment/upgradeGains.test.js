import { describe, it, expect } from 'vitest'
import { equipmentChanges, rideNumbers, compareMetric, compareChange, caveats, speedIn, MIN_RIDES } from './upgradeGains'
import { addDays } from '../../lib/pmc'
import { assignRides } from '../../lib/rideBikes'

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

// A ride on a gear `n` days from a date, with speed / power / HR as given.
// Saved Strava rows; compareChange reads them through assignRides(), as the screen does.
let nextId = 0
const ride = (gear, date, { kmh = 30, power = 200, hr = 140, min = 60, climb = 10, trainer = false } = {}) => ({
  source: 'strava', external_id: String(++nextId), sport: 'cycling', gear_external_id: gear, date, moving_time_s: min * 60, distance_m: kmh * 1000 * (min / 60),
  elevation_gain_m: climb * kmh * (min / 60), avg_power: power, normalized_power: power, avg_hr: hr, trainer, sport_type: 'ride',
})

describe('equipmentChanges', () => {
  it('lists dated parts, fits and bikes newest first, leaving out parts that came with the bike', () => {
    const list = equipmentChanges(garage)
    expect(list.map(c => c.id)).toEqual(['part:c4', 'part:c1', 'fit:f1', 'bike:b1'])
    expect(list.find(c => c.id === 'fit:f1').label).toBe('Bike fit on Tarmac (Ana)')
    expect(list.find(c => c.id === 'part:c4').linked).toBe(false)
  })
})

describe('rideNumbers', () => {
  it('leaves out short rides, gives indoor rides no speed and uses NP over HR for efficiency', () => {
    expect(rideNumbers(ride('g1', '2026-10-05', { min: 15 }))).toBeNull()
    const out = rideNumbers(ride('g1', '2026-10-05', { kmh: 30, power: 210, hr: 140 }))
    expect(out.kmh).toBeCloseTo(30, 5)
    expect(out.ef).toBeCloseTo(1.5, 5)
    expect(out.climb).toBeCloseTo(10, 5)
    expect(rideNumbers(ride('g1', '2026-10-05', { trainer: true })).kmh).toBeNull()
    expect(rideNumbers({ ...ride('g1', '2026-10-05'), avg_hr: null }).ef).toBeNull()
  })
})

describe('compareMetric', () => {
  it('needs enough rides each side', () => {
    expect(compareMetric([1, 2], [1, 2, 3]).verdict).toBe('few')
    expect(MIN_RIDES).toBe(3)
  })
  it('calls a gap well beyond the spread likely, one inside it no change', () => {
    const clear = compareMetric([30, 30.5, 29.5, 30, 30.2], [31.5, 32, 31.8, 31.6, 32.1])
    expect(clear.verdict).toBe('likely')
    expect(clear.diff).toBeCloseTo(1.76, 2)
    expect(clear.pct).toBeCloseTo(5.85, 1)
    expect(compareMetric([28, 32, 30, 26, 34], [29, 33, 31, 27, 34]).verdict).toBe('none')
    expect(compareMetric([28, 30, 32, 29], [30, 32, 34, 31]).verdict).toBe('maybe')
  })
})

describe('compareChange', () => {
  const change = equipmentChanges(garage).find(c => c.id === 'part:c1') // wheels, 1 Oct
  const before = [5, 10, 15, 20, 30].map(n => ride('g1', addDays('2026-10-01', -n), { kmh: 30 + (n % 3) * 0.2, power: 200 }))
  const after = [5, 10, 15, 20, 30].map(n => ride('g1', addDays('2026-10-01', n), { kmh: 31.5 + (n % 3) * 0.2, power: 200 }))
  const others = [
    ride('g1', '2026-10-01'),                        // the day itself: neither side
    ride('g1', addDays('2026-10-01', -80)),          // outside the window
    ride('g9', addDays('2026-10-01', 5), { kmh: 50 }), // another bike
  ]
  const rows = assignRides([...before, ...after, ...others], garage.bikes)

  it('compares the 8 weeks either side on the same bike', () => {
    const out = compareChange(change, { garage, rows, today: '2026-12-12' })
    expect(out.status).toBe('ready')
    expect(out.context.before.rides).toBe(5)
    expect(out.context.after.rides).toBe(5)
    expect(out.metrics.speed.verdict).toBe('likely')
    expect(out.metrics.speed.diff).toBeCloseTo(1.5, 1)
    expect(out.metrics.power.verdict).toBe('none') // same power, no spread
    expect(out.window).toEqual({ beforeFrom: '2026-08-06', afterTo: '2026-11-26' })
  })

  it('a new bike compares your other bikes before with this one after', () => {
    const bike = equipmentChanges(garage).find(c => c.id === 'bike:b1')
    const r = assignRides([1, 2, 3].map(n => ride('g9', addDays('2025-03-01', -n * 3))).concat([1, 2, 3].map(n => ride('g1', addDays('2025-03-01', n * 3)))), garage.bikes)
    const out = compareChange(bike, { garage, rows: r, today: '2026-12-12' })
    expect(out.context.before.rides).toBe(3)
    expect(out.context.after.rides).toBe(3)
  })

  it('says so for a bike without its rides linked, or a change still to come', () => {
    expect(compareChange(equipmentChanges(garage).find(c => c.id === 'part:c4'), { garage, rows }).status).toBe('unlinked')
    expect(compareChange({ ...change, date: '2026-12-20' }, { garage, rows, today: '2026-12-12' }).status).toBe('future')
  })

  it('reads fitness either side from the stored series', () => {
    const series = []
    for (let n = -60; n <= 60; n++) series.push({ date: addDays('2026-10-01', n), ctl: n < 0 ? 40 : 50 })
    const out = compareChange(change, { garage, rows, series, today: '2026-12-12' })
    expect(out.context.before.ctl).toBe(40)
    expect(out.context.after.ctl).toBe(50)
    expect(out.caveats[0]).toMatch(/CTL 40 → 50/)
  })
})

describe('caveats', () => {
  const side = { ctl: null, climb: 10 }
  it('flags a short time since, a fitness change and different terrain, and always the weather', () => {
    const list = caveats({ before: { ...side, ctl: 50 }, after: { ...side, ctl: 52, climb: 20 }, daysSince: 9 })
    expect(list[0]).toMatch(/Only 9 days/)
    expect(list.some(c => /CTL/.test(c))).toBe(false) // 4% isn't worth a note
    expect(list.some(c => /10 m climbing per km before, 20 after/.test(c))).toBe(true)
    expect(list[list.length - 1]).toMatch(/Weather/)
    expect(caveats({ before: side, after: side, daysSince: 56 })).toHaveLength(1)
  })
})

describe('speedIn', () => {
  it('shows mph unless the profile is metric', () => {
    expect(speedIn(32.18688, 'imperial')).toBeCloseTo(20, 5)
    expect(speedIn(30, 'metric')).toBe(30)
    expect(speedIn(null, 'metric')).toBeNull()
  })
})
