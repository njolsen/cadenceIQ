import { describe, it, expect } from 'vitest'
import { rideLoad, tssFromIF, intensityFactor, plannedTss, isHardRide, formatTss, ESTIMATED_TSS_PER_HOUR } from './tss'

describe('rideLoad', () => {
  it('scores power rides as hours × IF² × 100, with normalized power', () => {
    expect(rideLoad({ seconds: 3600, normalizedPower: 225, avgPower: 200, ftp: 300 }))
      .toEqual({ tss: 56, intensityFactor: 0.75, tssEstimated: false })
  })

  it('falls back to average power when there is no normalized power', () => {
    expect(rideLoad({ seconds: 3600, avgPower: 240, ftp: 300 })).toEqual({ tss: 64, intensityFactor: 0.8, tssEstimated: false })
  })

  it('estimates from duration when there is no FTP or no power', () => {
    const est = { tss: Math.round(1.5 * ESTIMATED_TSS_PER_HOUR), intensityFactor: null, tssEstimated: true }
    expect(rideLoad({ seconds: 5400, normalizedPower: 250, ftp: null })).toEqual(est)
    expect(rideLoad({ seconds: 5400, ftp: 300 })).toEqual(est)
  })

  it('rescores when FTP changes: a lower FTP means more load', () => {
    const at = ftp => rideLoad({ seconds: 3600, normalizedPower: 225, ftp }).tss
    expect(at(250)).toBeGreaterThan(at(300))
  })
})

describe('TSS helpers', () => {
  it('an hour at FTP is 100 TSS', () => expect(tssFromIF(3600, 1)).toBe(100))
  it('no IF without power or FTP', () => {
    expect(intensityFactor(0, 300)).toBeNull()
    expect(intensityFactor(200, null)).toBeNull()
  })
  it('scores planned workouts segment by segment', () => {
    expect(plannedTss([{ minutes: 60, ftpFraction: 1 }, { minutes: 30, ftpFraction: 0.5 }])).toBe(113) // 100 + 12.5
    expect(plannedTss([])).toBe(0)
  })
  it('hard rides are measured rides at IF 0.84+', () => {
    expect(isHardRide({ tss_estimated: false, intensity_factor: 0.84 })).toBe(true)
    expect(isHardRide({ tss_estimated: false, intensity_factor: 0.83 })).toBe(false)
    expect(isHardRide({ tss_estimated: true, intensity_factor: 0.9 })).toBe(false)
  })
  it('estimates read "~"', () => {
    expect(formatTss(52.4, true)).toBe('~52')
    expect(formatTss(70.6, false)).toBe('71')
  })
})
