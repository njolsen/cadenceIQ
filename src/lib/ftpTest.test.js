import { describe, expect, it } from 'vitest'
import { ftpFromTest, isFtpTest, testKind } from './ftpTest'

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
