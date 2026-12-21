import { describe, expect, it } from 'vitest'
import { ftpFromTest, isFtpTest, testKind, testResult, resultFromRides } from './ftpTest'

describe('FTP tests (CIQ-138)', () => {
  it('knows a test by its title', () => {
    for (const t of ['FTP test', 'FTP test (ramp)', 'Ramp test', 'Test: FTP', '20-min test', '20 minute test', '2x8 test', '2×8 test', '8-min test']) expect(isFtpTest(t)).toBe(true)
    for (const t of ['Threshold 2x20', 'Sweet spot', 'Test ride', 'Ramp-up endurance', '', null]) expect(isFtpTest(t)).toBe(false)
  })
  it('reads which test from the title, ramp by default', () => {
    expect(testKind('FTP test (ramp)')).toBe('ramp')
    expect(testKind('FTP test')).toBe('ramp')
    expect(testKind('20-min FTP test')).toBe('20min')
    expect(testKind('FTP test 2x8')).toBe('8min')
  })
  it('works out FTP: ramp 75% of best minute, 20 min 95%, 2×8 90%', () => {
    expect(ftpFromTest('ramp', 320)).toBe(240)
    expect(ftpFromTest('20min', 263)).toBe(250)
    expect(ftpFromTest('8min', 280)).toBe(252)
    expect(ftpFromTest('ramp', '300')).toBe(225)
  })
  it('refuses numbers that aren\'t a result', () => {
    for (const w of ['', 'abc', 0, 20, 5000, null]) expect(ftpFromTest('ramp', w)).toBeNull()
    expect(ftpFromTest('vo2', 300)).toBeNull()
  })
})

describe('testResult (CIQ-146)', () => {
  const efforts = { 60: 380, 300: 320, 480: 305, 1200: 280, '480x2': [305, 296] }
  it('reads the number each test needs from the ride', () => {
    expect(testResult('ramp', efforts)).toBe(380)
    expect(testResult('20min', efforts)).toBe(280)
    expect(testResult('8min', efforts)).toBe(301)
  })
  it('null when the ride has no such effort', () => {
    expect(testResult('20min', { 60: 380 })).toBeNull()
    expect(testResult('8min', { 60: 380 })).toBeNull()
    expect(testResult('ramp', null)).toBeNull()
  })
})

describe('resultFromRides (CIQ-146)', () => {
  it("picks the day's ride with the best result for the test", () => {
    const warmup = { name: 'Spin', best_efforts: { 60: 250 } }
    const test = { name: 'Ramp test', best_efforts: { 60: 410, 1200: 230 } }
    expect(resultFromRides('ramp', [warmup, test])).toEqual({ watts: 410, ride: test })
    expect(resultFromRides('8min', [warmup, test])).toBeNull()
    expect(resultFromRides('ramp', [])).toBeNull()
    expect(resultFromRides('ramp', [{ name: 'Strava ride', best_efforts: null }])).toBeNull()
  })
})
