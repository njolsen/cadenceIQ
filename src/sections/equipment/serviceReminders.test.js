import { describe, it, expect } from 'vitest'
import { serviceReminders, reminderDetail } from './serviceReminders'

const today = '2026-12-11'
const bike = { id: 'b1', name: 'Emonda', type: 'Road', purchasedOn: '2025-12-11', miles: 4000, retiredOn: null }
// Bought a year ago with 4,000 mi: a part installed with the bike has ~4,000 ridden.
const comp = (id, name, limit, extra = {}) => ({ id, name, limit, miles: 0, installedWithBike: true, lastReplaced: '', ...extra })

describe('serviceReminders', () => {
  it('flags parts at 80% and past 100%, due first', () => {
    const garage = {
      bikes: [bike],
      components: { b1: [comp('c1', 'Chain', 5000), comp('c2', 'Rear Tyre', 3000), comp('c3', 'Cassette', 10000), comp('c4', 'Bar Tape', null)] },
    }
    const r = serviceReminders(garage, today)
    expect(r.map(x => [x.name, x.level])).toEqual([['Rear Tyre', 'due'], ['Chain', 'near']])
    expect(reminderDetail(r[0])).toBe('4,000 of 3,000 mi')
    expect(reminderDetail(r[1])).toBe('80% of 5,000 mi')
    // a metric rider sees km (CIQ-132)
    expect(reminderDetail(r[0], 'metric')).toBe('6,437 of 4,828 km')
    expect(reminderDetail(r[1], 'metric')).toBe('80% of 8,047 km')
  })

  it('skips retired bikes', () => {
    const garage = { bikes: [{ ...bike, retiredOn: '2026-11-01' }], components: { b1: [comp('c1', 'Chain', 1000)] } }
    expect(serviceReminders(garage, today)).toEqual([])
  })

  it('goes by age for helmets', () => {
    const helmet = { id: 'h', name: 'Road Helmet', type: 'Helmet', purchasedOn: '2020-06-01', miles: 0 }
    const r = serviceReminders({ bikes: [helmet], components: { h: [comp('c', 'Road Helmet', null)] } }, today)
    expect(r).toMatchObject([{ level: 'near', years: 6 }])
    expect(reminderDetail(r[0])).toBe('6 years old')
  })

  it('counts a linked bike\'s saved rides, not its odometer (CIQ-22)', () => {
    // Linked to Strava gear g1: 2,600 mi ridden outdoors + 1,000 indoors since purchase.
    const rideRows = [
      { source: 'strava', external_id: '1', sport: 'cycling', gear_external_id: 'g1', date: '2026-03-01', distance_m: 2600 * 1609.344, trainer: false },
      { source: 'strava', external_id: '2', sport: 'cycling', gear_external_id: 'g1', date: '2026-04-01', distance_m: 1000 * 1609.344, trainer: true },
    ]
    const garage = {
      bikes: [{ ...bike, stravaGearId: 'g1' }],
      components: { b1: [comp('c1', 'Chain', 4000), comp('c2', 'Rear Tyre', 3000)] },
      rideRows,
    }
    // Chain: 3,600 mi of 4,000 (90%, near). Tyre: indoor rides left out, 2,600 of 3,000 (near).
    const r = serviceReminders(garage, today)
    expect(r.map(x => [x.name, x.level, Math.round(x.miles)])).toEqual([['Chain', 'near', 3600], ['Rear Tyre', 'near', 2600]])
  })

  it('counts Garmin and Zwift rides on the default bikes, without Strava (CIQ-118)', () => {
    const rideRows = [
      { source: 'garmin', external_id: '1', sport: 'cycling', date: '2026-03-01', start_time: '2026-03-01T12:00:00Z', moving_time_s: 3600, distance_m: 2600 * 1609.344, trainer: false },
      { source: 'zwift', external_id: '2', sport: 'cycling', sport_type: 'virtual_ride', date: '2026-04-01', start_time: '2026-04-01T12:00:00Z', moving_time_s: 3600, distance_m: 1000 * 1609.344 },
    ]
    const garage = {
      bikes: [{ ...bike, defaultOutdoor: true, defaultIndoor: true }],
      components: { b1: [comp('c1', 'Chain', 4000), comp('c2', 'Rear Tyre', 3000)] },
      rideRows,
    }
    const r = serviceReminders(garage, today)
    expect(r.map(x => [x.name, x.level, Math.round(x.miles)])).toEqual([['Chain', 'near', 3600], ['Rear Tyre', 'near', 2600]])
  })
})
