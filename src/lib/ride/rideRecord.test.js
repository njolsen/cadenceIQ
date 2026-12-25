import { describe, it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import FitParser from 'fit-file-parser'
import { gzipSync, strToU8 } from 'fflate'
import { fitCrc } from '../fit/fitEncode'
import { RECORD, fitFileName, longEnough, packSamples, rideActivity, rideToFit, samplesPath, samplesSummary, unpackSamples } from './rideRecord'
import { activityRow, rowToActivity } from '../activityRows'
import { resultFromRides } from '../ftpTest'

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
    expect(back.samples[700]).toEqual({ ...samples[700], step: null, target: null, speed: null })
    expect(back.samples[5].hr).toBeNull()
  })
  it('keeps each second\'s step and target and the workout\'s steps (CIQ-201)', () => {
    const withSteps = samples.map((x, i) => ({ ...x, step: i < 600 ? 0 : 1, target: i < 600 ? 200 : 300 }))
    const back = unpackSamples(packSamples(START, withSteps, [{ dur: 600, v: 0.8 }, { dur: 600, v: 1.2, extra: 1 }, { dur: 0, v: 1 }]))
    expect(back.samples[700]).toMatchObject({ step: 1, target: 300 })
    expect(back.steps).toEqual([{ dur: 600, v: 0.8 }, { dur: 600, v: 1.2 }])
  })
  it('still reads a version-1 file (no steps)', () => {
    const v1 = gzipSync(strToU8(JSON.stringify({ v: 1, start: START, t: [0, 1], power: [100, 110], hr: [null, 120], cadence: [90, 91] })))
    const back = unpackSamples(v1)
    expect(back.samples[1]).toEqual({ t: START + 1000, power: 110, hr: 120, cadence: 91, step: null, target: null, speed: null })
    expect(back.steps).toEqual([])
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

describe('when the ride starts', () => {
  it('is the first second pedaled, not the tap on Start ride', async () => {
    const pressed = START - 27 * 60 * 1000
    const ride = rideActivity({ workout: null, startMs: pressed, endMs: START + 1230 * 1000, samples, ftp: 250 })
    expect(ride.external_id).toBe(String(pressed))
    expect(ride.start_time).toBe(new Date(START).toISOString())
    expect(ride.elapsed_time_s).toBe(1230)
    const fit = await parse(rideToFit({ samples, ftp: 250 }))
    expect(new Date(fit.sessions[0].start_time).getTime()).toBe(START)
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
    const fed = rideActivity({ workout, startMs: START, endMs: START + 1300_000, samples, ftp: 250, fuel: { rate: 60, target: 20.4 } })
    expect(fed.raw.fuel).toEqual({ rate: 60, target: 20 })
    expect(rideActivity({ workout, startMs: START, endMs: START, samples, ftp: 250, fuel: { rate: 0, target: 0 } }).raw.fuel).toBeUndefined()
  })
  it('keeps the trainer, its modes and dropouts, and marks the trainer test (CIQ-203)', () => {
    const trainer = { name: 'KICKR', erg: true, simulation: true, control: true, dropouts: 2, dropSeconds: 14.6, extra: 'x' }
    const r = rideActivity({ workout: { ...workout, trainerTest: { sections: [] } }, startMs: START, endMs: START, samples, ftp: 250, trainer })
    expect(r.raw.trainer).toEqual({ name: 'KICKR', erg: true, simulation: true, resistance: false, spinDown: false, control: true, dropouts: 2, dropSeconds: 15 })
    expect(r.raw.trainerTest).toBe(true)
    expect(ride.raw.trainer).toBeUndefined()
  })
  it('makes an activities row', () => {
    const row = activityRow('u1', ride)
    expect(row).toMatchObject({ source: 'cadenceiq', external_id: String(START), avg_power: 250, avg_cadence: 90, tss_estimated: false, trainer: true })
    expect(row.best_efforts['60']).toBe(300)
  })
})

describe('the .fit file', () => {
  it('is a valid FIT activity that other apps read back', async () => {
    const bytes = rideToFit({ samples, ftp: 250 })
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
    expect(() => rideToFit({ samples: [] })).toThrow()
  })
  it('gets a plain file name', () => {
    expect(fitFileName('Threshold 2 × 10', START)).toMatch(/^cadenceiq-2026-12-20-\d{4}-threshold-2-10\.fit$/)
  })
})

describe('an FTP test ridden in CadenceIQ (CIQ-201)', () => {
  // A ramp: a minute at each step from 150 W up 20 W a minute, then easy.
  const ramp = Array.from({ length: 900 }, (_, i) => ({ t: START + i * 1000, power: i < 720 ? 150 + 20 * Math.floor(i / 60) : 100, hr: 150, cadence: 90 }))
  // 2 × 8 min at 300 and 290 W with 10 minutes easy between.
  const twoByEight = [...Array(480).fill(300), ...Array(600).fill(150), ...Array(480).fill(290)]
    .map((power, i) => ({ t: START + i * 1000, power, hr: 150, cadence: 90 }))
  const saved = s => rowToActivity({ ...activityRow('u1', rideActivity({ workout: { name: 'Ramp test' }, startMs: START, endMs: START + s.length * 1000, samples: s, ftp: 250 })), id: 'r1' }, 250)
  it('fills in Enter your result from the saved ride: ramp = best minute, 2 × 8 = the pair', () => {
    expect(resultFromRides('ramp', [saved(ramp)]).watts).toBe(370)
    expect(resultFromRides('8min', [saved(twoByEight)]).watts).toBe(295)
  })
  it('keeps the best 5 seconds and hour for the power curve', () => {
    const e = rideActivity({ startMs: START, endMs: START + 3600e3, samples: Array.from({ length: 3600 }, (_, i) => ({ t: START + i * 1000, power: i < 5 ? 800 : 200 })), ftp: 250 }).best_efforts
    expect(e[5]).toBe(800)
    expect(e[3600]).toBeGreaterThan(200)
  })
})

describe('speed and distance (CIQ-273)', () => {
  const moving = samples.map(x => ({ ...x, speed: 9.5 }))
  it('are kept with the recording and add up to the ride\'s distance', () => {
    expect(unpackSamples(packSamples(START, moving)).samples[3].speed).toBe(9.5)
    expect(samplesSummary(moving, 250)).toMatchObject({ distanceM: 11400, avgSpeed: 9.5, maxSpeed: 9.5 })
    expect(rideActivity({ startMs: START, endMs: START + 1230000, samples: moving, ftp: 250 }).distance_m).toBe(11400)
    expect(samplesSummary(samples, 250)).toMatchObject({ distanceM: null, avgSpeed: null })
  })
  it('go into the FIT file, per second and in total', async () => {
    const fit = await parse(rideToFit({ samples: moving, ftp: 250 }))
    expect(fit.records.at(-1).distance).toBeCloseTo(11400, 0)
    expect(fit.records[10].speed).toBeCloseTo(9.5, 2)
    expect(fit.sessions[0].total_distance).toBeCloseTo(11400, 0)
    expect(fit.sessions[0].avg_speed).toBeCloseTo(9.5, 2)
  })
})
