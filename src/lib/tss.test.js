import { describe, it, expect } from 'vitest'
import { rideLoad, tssFromIF, intensityFactor, plannedTss, isHardRide, formatTss, scoringWith, loadEstimates, estimateText, estimateHint, methodText, ESTIMATED_TSS_PER_HOUR, HR_IF_MAX } from './tss'

describe('rideLoad', () => {
  it('scores power rides as hours × IF² × 100, with normalized power', () => {
    expect(rideLoad({ seconds: 3600, normalizedPower: 225, avgPower: 200, ftp: 300 }))
      .toEqual({ tss: 56, intensityFactor: 0.75, tssEstimated: false, tssMethod: 'power' })
  })

  it('falls back to average power when there is no normalized power', () => {
    expect(rideLoad({ seconds: 3600, avgPower: 240, ftp: 300 })).toEqual({ tss: 64, intensityFactor: 0.8, tssEstimated: false, tssMethod: 'power' })
  })

  it('estimates from duration when there is no FTP or no power', () => {
    const est = { tss: Math.round(1.5 * ESTIMATED_TSS_PER_HOUR), intensityFactor: null, tssEstimated: true, tssMethod: 'time' }
    expect(rideLoad({ seconds: 5400, normalizedPower: 250, ftp: null })).toEqual(est)
    expect(rideLoad({ seconds: 5400, ftp: 300 })).toEqual(est)
  })

  it('estimates from heart rate without power, against the threshold heart rate (CIQ-243)', () => {
    // 1.5 h at 136 / 170 = 0.8 → 1.5 × 0.64 × 100 = 96
    expect(rideLoad({ seconds: 5400, avgHr: 136, thresholdHr: 170 })).toEqual({ tss: 96, intensityFactor: null, tssEstimated: true, tssMethod: 'hr' })
    // no FTP but power: still heart rate
    expect(rideLoad({ seconds: 5400, normalizedPower: 250, ftp: null, avgHr: 136, thresholdHr: 170 }).tssMethod).toBe('hr')
    // power and FTP win over heart rate
    expect(rideLoad({ seconds: 3600, normalizedPower: 225, ftp: 300, avgHr: 160, thresholdHr: 170 }).tssMethod).toBe('power')
    // capped: an hour well above threshold counts as HR_IF_MAX
    expect(rideLoad({ seconds: 3600, avgHr: 200, thresholdHr: 170 }).tss).toBe(Math.round(HR_IF_MAX * HR_IF_MAX * 100))
  })

  it('falls back to time without a threshold heart rate or a real heart rate reading', () => {
    expect(rideLoad({ seconds: 3600, avgHr: 140 }).tssMethod).toBe('time')
    expect(rideLoad({ seconds: 3600, avgHr: 0, thresholdHr: 170 }).tssMethod).toBe('time')
    expect(rideLoad({ seconds: 3600, avgHr: 30, thresholdHr: 170 }).tssMethod).toBe('time')
  })

  it('reads an FTP or { ftp, thresholdHr } as the scoring', () => {
    expect(scoringWith(250)).toEqual({ ftp: 250, thresholdHr: null })
    expect(scoringWith(null)).toEqual({ ftp: null, thresholdHr: null })
    expect(scoringWith({ ftp: null, thresholdHr: 170 })).toEqual({ ftp: null, thresholdHr: 170 })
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

describe('how estimated load was worked out (CIQ-243)', () => {
  const rides = [
    { tss_estimated: false, est_tss: 60, tss_method: 'power' },
    { tss_estimated: true, est_tss: 80, tss_method: 'hr', heart_rate: 140 },
    { tss_estimated: true, est_tss: 50, tss_method: 'time', heart_rate: 135 },
    { tss_estimated: true, est_tss: 40, tss_method: 'time', heart_rate: 0 },
    { tss_estimated: true, est_tss: 0, tss_method: 'time' },
  ]
  it('counts the rides by method', () => {
    expect(loadEstimates(rides)).toEqual({ hr: 1, time: 2, timeWithHr: 1 })
    expect(loadEstimates([])).toEqual({ hr: 0, time: 0, timeWithHr: 0 })
  })
  it('says how in one sentence', () => {
    expect(estimateText(loadEstimates(rides))).toBe('Load estimated for 3 rides without power: 1 from heart rate, 2 from ride time.')
    expect(estimateText({ hr: 2, time: 0 })).toBe('Load estimated for 2 rides without power, from heart rate.')
    expect(estimateText({ hr: 0, time: 1 })).toBe('Load estimated for 1 ride without power, from ride time.')
    expect(estimateText({ hr: 0, time: 0 })).toBeNull()
  })
  it('asks for a threshold heart rate only when it would help', () => {
    expect(estimateHint({ timeWithHr: 1 })).toMatch(/threshold heart rate/)
    expect(estimateHint({ timeWithHr: 0 })).toBeNull()
  })
  it('names a day\'s method', () => {
    expect(methodText([rides[1]])).toBe('Estimated from heart rate (no power data)')
    expect(methodText([rides[2]])).toBe('Estimated from ride time (no power data)')
    expect(methodText(rides.slice(1, 3))).toBe('Estimated from heart rate and ride time (no power data)')
    expect(methodText([rides[0]])).toBeNull()
  })
})
