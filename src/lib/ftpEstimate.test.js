import { describe, it, expect } from 'vitest'
import { suggestFtp, rideCandidate, suggestionSource, noSuggestionText } from './ftpEstimate.js'

const TODAY = '2026-12-14'
const ride = (o) => ({ sport: 'cycling', date: '2026-12-01', name: 'Ride', moving_time_s: 3600, ...o })

describe('rideCandidate', () => {
  it('takes 95% of the best 20 minutes', () => {
    expect(rideCandidate(ride({ moving_time_s: 7200, best_efforts: { 1200: 280 } })))
      .toEqual({ basis: 'best20', watts: 280, ftp: 266 })
  })
  it('takes 95% of NP only on a 20–60 minute ride', () => {
    expect(rideCandidate(ride({ moving_time_s: 40 * 60, normalized_power: 260 }))).toEqual({ basis: 'np', watts: 260, ftp: 247 })
    expect(rideCandidate(ride({ moving_time_s: 61 * 60, normalized_power: 260 }))).toBeNull()
    expect(rideCandidate(ride({ moving_time_s: 19 * 60, normalized_power: 260 }))).toBeNull()
  })
  it('keeps the higher of the two', () => {
    expect(rideCandidate(ride({ moving_time_s: 45 * 60, normalized_power: 250, best_efforts: { 1200: 290 } })).basis).toBe('best20')
  })
  it('ignores runs and numbers that are not believable', () => {
    expect(rideCandidate(ride({ sport: 'running', best_efforts: { 1200: 280 } }))).toBeNull()
    expect(rideCandidate(ride({ best_efforts: { 1200: 900 } }))).toBeNull()
    expect(rideCandidate(ride({ best_efforts: { 1200: 40 } }))).toBeNull()
  })
})

describe('suggestFtp', () => {
  it('picks the best effort of the last 8 weeks and names the ride', () => {
    const rides = [
      ride({ date: '2026-12-10', name: 'Tempo', moving_time_s: 50 * 60, normalized_power: 240 }),
      ride({ date: '2026-11-20', name: 'Hill reps', moving_time_s: 5400, best_efforts: { 1200: 270 } }),
      ride({ date: '2026-10-01', name: 'Old race', best_efforts: { 1200: 330 } }), // too old
      ride({ date: '2026-12-15', name: 'Tomorrow', best_efforts: { 1200: 330 } }),  // not yet
    ]
    const s = suggestFtp(rides, TODAY)
    expect(s.ftp).toBe(257)
    expect(s.ride.name).toBe('Hill reps')
    expect(suggestionSource(s)).toMatch(/^Estimated from 'Hill reps' on 2026-11-20: 95% of your best 20 minutes \(270 W\)/)
  })
  it('counts the window as 56 days including today', () => {
    expect(suggestFtp([ride({ date: '2026-10-20', best_efforts: { 1200: 300 } })], TODAY).ftp).toBe(285)
    expect(suggestFtp([ride({ date: '2026-10-19', best_efforts: { 1200: 300 } })], TODAY).ftp).toBeNull()
  })
  it('says when there is no power at all', () => {
    const s = suggestFtp([ride({ avg_hr: 140 })], TODAY)
    expect(s).toEqual({ ftp: null, reason: 'no-power' })
    expect(noSuggestionText(s)).toMatch(/no rides with power/)
    expect(suggestFtp([], TODAY).reason).toBe('no-power')
    expect(suggestFtp(null, TODAY).reason).toBe('no-power')
  })
  it('says when the power rides give no 20-minute effort', () => {
    const s = suggestFtp([ride({ moving_time_s: 3 * 3600, normalized_power: 200 })], TODAY)
    expect(s).toEqual({ ftp: null, reason: 'no-effort' })
    expect(noSuggestionText(s)).toMatch(/best 20 minutes of power/)
  })
})
