import { describe, it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import FitParser from 'fit-file-parser'
import { fitCrc } from '../fit/fitEncode'
import { RECORD, fitFileName, longEnough, packSamples, rideActivity, rideToFit, samplesPath, samplesSummary, unpackSamples } from './rideRecord'
import { activityRow } from '../activityRows'

const START = Date.UTC(2026, 11, 20, 15, 0, 0)
// 20 minutes: 10 at 200 W, 10 at 300 W, HR and cadence throughout, a few missing readings.
const samples = Array.from({ length: 1200 }, (_, i) => ({
  t: START + i * 1000 + (i >= 600 ? 30000 : 0), // a 30-second stop halfway
  power: i < 600 ? 200 : 300,
  hr: i === 5 ? null : 130 + Math.floor(i / 120),
  cadence: i === 7 ? null : 90,
}))

const parse = bytes => new Promise((resolve, reject) => {
  const Parser = FitParser.default ?? FitParser
  new Parser({ force: false, mode: 'list' }).parse(Buffer.from(bytes), (err, data) => (err ? reject(err) : resolve(data)))
})

describe('samples file', () => {
  it('round-trips through gzip, times kept to the second', () => {
    const back = unpackSamples(packSamples(START, samples))
    expect(back.startMs).toBe(START)
    expect(back.samples).toHaveLength(1200)
    expect(back.samples[700]).toEqual(samples[700])
    expect(back.samples[5].hr).toBeNull()
  })
  it('is small: well under 100 kB an hour', () => {
    const hour = Array.from({ length: 3600 }, (_, i) => ({ t: START + i * 1000, power: 180 + (i * 7) % 60, hr: 120 + (i % 30), cadence: 85 + (i % 10) }))
    expect(packSamples(START, hour).length).toBeLessThan(100_000)
  })
  it('refuses anything else', () => {
    expect(() => unpackSamples(packSamples(START, samples).map((b, i) => (i > 20 ? 0 : b)))).toThrow()
  })
  it('lives in the rider\'s own folder', () => {
    expect(samplesPath('u1', START)).toBe(`u1/${START}.json.gz`)
  })
})

describe('summary', () => {
  it('scores the ride with the one TSS formula at the rider\'s FTP', () => {
    const s = samplesSummary(samples, 250)
    expect(s.seconds).toBe(1200)
    expect(s.avgPower).toBe(250)
    expect(s.np).toBeGreaterThan(250)
    expect(s.tssEstimated).toBe(false)
    expect(s.intensityFactor).toBeCloseTo(s.np / 250, 3)
    expect(s.tss).toBe(Math.round((1200 / 3600) * (s.np / 250) ** 2 * 100))
    expect(s.avgCadence).toBe(90)
    expect(s.maxHr).toBe(139)
    expect(s.efforts['60']).toBe(300)
    expect(s.efforts['1200']).toBe(250)
  })
  it('without an FTP the TSS is an estimate', () => {
    expect(samplesSummary(samples, null).tssEstimated).toBe(true)
  })
  it('without power: no power numbers, an estimated TSS', () => {
    const s = samplesSummary(samples.map(x => ({ ...x, power: null })), 250)
    expect(s.avgPower).toBeNull()
    expect(s.np).toBeNull()
    expect(s.efforts).toBeNull()
    expect(s.tssEstimated).toBe(true)
  })
  it('saves a ride only from a minute of riding', () => {
    expect(longEnough(samples.slice(0, RECORD.MIN_SAVE_S - 1))).toBe(false)
    expect(longEnough(samples.slice(0, RECORD.MIN_SAVE_S))).toBe(true)
  })
})

describe('the saved ride', () => {
  const workout = { id: 'w1', name: 'Threshold 2 × 10', date: '2026-12-20', blocks: [] }
  const ride = rideActivity({ workout, startMs: START, endMs: START + 1300_000, samples, ftp: 250, devices: ['Sim Trainer', 'Sim HR', null] })
  it('is an indoor CadenceIQ ride keyed by its start', () => {
    expect(ride).toMatchObject({ source: 'cadenceiq', external_id: String(START), trainer: true, sport: 'cycling', name: 'Threshold 2 × 10', moving_time_s: 1200, elapsed_time_s: 1300 })
    expect(ride.raw).toEqual({ workout: { id: 'w1', name: 'Threshold 2 × 10', date: '2026-12-20' }, devices: ['Sim Trainer', 'Sim HR'] })
  })
  it('keeps what was eaten (CIQ-212)', () => {
    const fed = rideActivity({ workout, startMs: START, endMs: START + 1300_000, samples, ftp: 250, fuel: { rate: 60, eaten: 20, target: 20.4 } })
    expect(fed.raw.fuel).toEqual({ rate: 60, eaten: 20, target: 20 })
    expect(rideActivity({ workout, startMs: START, endMs: START, samples, ftp: 250, fuel: { rate: 0, eaten: 0, target: 0 } }).raw.fuel).toBeUndefined()
  })
  it('makes an activities row', () => {
    const row = activityRow('u1', ride)
    expect(row).toMatchObject({ source: 'cadenceiq', external_id: String(START), avg_power: 250, avg_cadence: 90, tss_estimated: false, trainer: true })
    expect(row.best_efforts['60']).toBe(300)
  })
})

describe('the .fit file', () => {
  it('is a valid FIT activity that other apps read back', async () => {
    const bytes = rideToFit({ startMs: START, samples, ftp: 250 })
    expect(fitCrc(bytes)).toBe(0)
    const data = await parse(bytes)
    expect(data.records).toHaveLength(1200)
    expect(data.records[0].power).toBe(200)
    expect(data.records[700].power).toBe(300)
    expect(data.records[700].cadence).toBe(90)
    expect(data.records[5].heart_rate).toBeUndefined()
    const session = data.sessions[0]
    expect(session.sport).toBe('cycling')
    expect(session.sub_sport).toBe('indoor_cycling')
    expect(session.total_timer_time).toBe(1200)
    expect(session.total_elapsed_time).toBe(1229)
    expect(session.avg_power).toBe(250)
    expect(session.normalized_power).toBe(samplesSummary(samples, 250).np)
    expect(data.laps).toHaveLength(1)
    expect(data.file_id?.type ?? data.file_ids?.[0]?.type).toBe('activity')
  })
  it('needs something recorded', () => {
    expect(() => rideToFit({ startMs: START, samples: [] })).toThrow()
  })
  it('gets a plain file name', () => {
    expect(fitFileName('Threshold 2 × 10', START)).toMatch(/^cadenceiq-2026-12-20-\d{4}-threshold-2-10\.fit$/)
  })
})
