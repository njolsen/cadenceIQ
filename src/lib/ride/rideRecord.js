import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate'
import { toIsoDate } from '../dates.js'
import { rideLoad } from '../tss.js'
import { bestEfforts, cleanEfforts } from '../bestEfforts.js'
import { normalizedPower } from '../trackFiles.js'
import { INVALID, T, fitFile, fitTime } from '../fit/fitEncode.js'

// A ride recorded in CadenceIQ (CIQ-200): what's saved and what can be downloaded. Pure.
//   samples = one per second the clock ran: { t: Unix ms, power, hr, cadence, step, target, speed } (null
//   when missing; step = the workout step's index, target = its watts then, since CIQ-201; speed in
//   m/s worked out from power, speed.js, since CIQ-273).
//   steps = the workout's steps ridden ([{ dur: s, v: share of FTP }], CIQ-201), kept with them.
//   A free ride's laps (CIQ-228) are its steps, with v 0.
//   The summary goes to `activities` (source 'cadenceiq', external_id = when Start ride was pressed,
//   in ms; start_time = the first second pedaled);
//   the samples go, gzipped, to the private bucket `ride-samples` (services/indoorRideApi.js).

export const RECORD = {
  MIN_SAVE_S: 60,        // a ride pedaled for less than this isn't saved (a tap on Start, a test)
  SAMPLES_VERSION: 3,    // 2 adds step, target and the steps (CIQ-201), 3 speed (CIQ-273); older are still read
  BUCKET: 'ride-samples',
}

export const SOURCE = 'cadenceiq'
const num = v => (Number.isFinite(v) ? v : null)
const avg = list => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null)

export const longEnough = samples => (samples?.length ?? 0) >= RECORD.MIN_SAVE_S

// The bucket path: the rider's own folder, one file per ride.
export const samplesPath = (userId, startMs) => `${userId}/${startMs}.json.gz`

// Samples → gzipped JSON (columns, times as seconds after the start) and back.
const cleanSteps = steps => (Array.isArray(steps) ? steps : [])
  .map(x => ({ dur: Math.round(Number(x?.dur) || 0), v: Number(x?.v) || 0 })).filter(x => x.dur > 0)
export function packSamples(startMs, samples, steps) {
  const col = k => samples.map(s => num(s[k]))
  const body = {
    v: RECORD.SAMPLES_VERSION, start: startMs, t: samples.map(s => Math.round((s.t - startMs) / 1000)),
    power: col('power'), hr: col('hr'), cadence: col('cadence'), step: col('step'), target: col('target'),
    speed: samples.map(s => (Number.isFinite(s.speed) ? +s.speed.toFixed(2) : null)),
    steps: cleanSteps(steps),
  }
  return gzipSync(strToU8(JSON.stringify(body)))
}
// → { startMs, samples, steps } (an older file has no speed, or no step, target or steps: null / []).
export function unpackSamples(bytes) {
  const body = JSON.parse(strFromU8(gunzipSync(bytes)))
  if (![1, 2, RECORD.SAMPLES_VERSION].includes(body?.v) || !Array.isArray(body.t)) throw new Error('Not a CadenceIQ ride file')
  const at = (k, i) => num(body[k]?.[i])
  return {
    startMs: body.start,
    samples: body.t.map((t, i) => ({ t: body.start + t * 1000, power: at('power', i), hr: at('hr', i), cadence: at('cadence', i), step: at('step', i), target: at('target', i), speed: at('speed', i) })),
    steps: cleanSteps(body.steps),
  }
}

// What the samples add up to: averages, maxima, NP, TSS at the rider's FTP (lib/tss.js).
export function samplesSummary(samples, ftp) {
  const watts = samples.map(s => Math.max(0, num(s.power) ?? 0))
  const hasPower = samples.some(s => num(s.power) != null)
  const hrs = samples.map(s => num(s.hr)).filter(v => v > 0)
  const cads = samples.map(s => num(s.cadence)).filter(v => v > 0)
  const seconds = samples.length
  const np = hasPower ? normalizedPower(watts) || null : null
  const avgPower = hasPower ? avg(watts) : null
  const load = rideLoad({ seconds, normalizedPower: np, avgPower, ftp })
  // One sample a second, so the speeds add up to the distance.
  const speeds = samples.map(s => num(s.speed)).filter(v => v != null)
  const distanceM = speeds.length ? Math.round(speeds.reduce((a, b) => a + b, 0)) : null
  return {
    distanceM, avgSpeed: distanceM == null ? null : distanceM / seconds, maxSpeed: speeds.length ? Math.max(...speeds) : null,
    seconds, avgPower, np, maxPower: hasPower ? Math.max(...watts) : null,
    avgHr: avg(hrs), maxHr: hrs.length ? Math.max(...hrs) : null, avgCadence: avg(cads),
    tss: load.tss, tssEstimated: load.tssEstimated, intensityFactor: load.intensityFactor,
    efforts: hasPower ? cleanEfforts(bestEfforts(watts)) : null,
  }
}

// The ride in the API shape activityRow() takes, plus what only this source keeps (`raw`).
// workout = the planned workout ridden ({ id, name, date }); devices = names of what was connected.
// The ride's fuel for raw (CIQ-212): { rate, target } in grams, or null with nothing to keep.
function fuelRecord(fuel) {
  const n = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0)
  if (!fuel || !(fuel.rate > 0)) return null
  return { rate: n(fuel.rate), target: n(fuel.target) }
}

// The trainer's details (CIQ-203, from trainerInfo()): its name, modes and dropouts, so problems
// can be traced brand by brand. Only these fields, checked.
function trainerRecord(t) {
  if (!t?.name) return null
  const n = v => (Number.isFinite(v) && v >= 0 ? Math.round(v) : 0)
  return {
    name: String(t.name).slice(0, 60),
    erg: t.erg === true, simulation: t.simulation === true, resistance: t.resistance === true, spinDown: t.spinDown === true, control: t.control === true,
    dropouts: n(t.dropouts), dropSeconds: n(t.dropSeconds),
  }
}

export function rideActivity({ workout, startMs, endMs, samples, ftp, devices, fuel, trainer }) {
  const s = samplesSummary(samples, ftp)
  // The ride starts at the first second pedaled, not at the tap on Start ride: the clock waits
  // for pedaling, and every other copy of the ride (Strava, a head unit) starts there too.
  const firstMs = samples[0]?.t ?? startMs
  return {
    source: SOURCE,
    external_id: String(startMs),
    name: workout?.name?.trim() || 'Indoor ride',
    sport: 'cycling',
    sport_type: 'ride',
    trainer: true,
    date: toIsoDate(new Date(firstMs)),
    start_time: new Date(firstMs).toISOString(),
    moving_time_s: s.seconds,
    elapsed_time_s: Math.max(s.seconds, Math.round((endMs - firstMs) / 1000)),
    distance_m: s.distanceM,
    avg_power: s.avgPower,
    normalized_power: s.np,
    heart_rate: s.avgHr,
    max_hr: s.maxHr,
    cadence: s.avgCadence,
    est_tss: s.tss,
    tss_estimated: s.tssEstimated,
    intensity_factor: s.intensityFactor,
    best_efforts: s.efforts,
    raw: {
      workout: workout ? { id: workout.id ?? null, name: workout.name ?? null, date: workout.date ?? null } : null,
      devices: (devices ?? []).filter(Boolean).slice(0, 4).map(d => String(d).slice(0, 60)),
      ...(fuelRecord(fuel) && { fuel: fuelRecord(fuel) }),
      ...(trainerRecord(trainer) && { trainer: trainerRecord(trainer) }),
      ...(workout?.trainerTest && { trainerTest: true }),
    },
  }
}

// FIT messages used below (global numbers and fields from the FIT profile).
const MSG = { fileId: 0, record: 20, event: 21, lap: 19, session: 18, activity: 34 }
const EVENT = { timer: 0, activity: 26 }
const TYPE = { start: 0, stop: 1, stopAll: 4 }
const SPORT = { cycling: 2 }, SUB_SPORT = { indoorCycling: 6 }
const or = (v, invalid) => (Number.isFinite(v) ? v : invalid)

// The ride as a standard FIT activity file, to upload to Strava, Garmin Connect, TrainingPeaks…
// One record per second ridden, one lap, one session (indoor cycling).
export function rideToFit({ samples, ftp }) {
  if (!samples?.length) throw new Error('Nothing was recorded')
  const s = samplesSummary(samples, ftp)
  const start = fitTime(samples[0].t) // the first second pedaled
  const end = fitTime(samples[samples.length - 1].t)
  const elapsedMs = Math.max(0, end - start) * 1000
  const timerMs = s.seconds * 1000
  const u8 = v => or(v == null ? null : Math.min(254, Math.round(v)), INVALID.uint8)
  const u16 = v => or(v == null ? null : Math.min(65534, Math.round(v)), INVALID.uint16)
  const u32 = v => or(v == null ? null : Math.round(v), INVALID.uint32)
  const mmps = v => u16(v == null ? null : v * 1000) // FIT speeds are in mm/s, distances in cm
  let covered = null
  const records = samples.map(x => {
    if (num(x.speed) != null) covered = (covered ?? 0) + x.speed
    return [2, MSG.record, [[253, T.uint32, fitTime(x.t)], [7, T.uint16, u16(x.power)], [3, T.uint8, u8(x.hr)], [4, T.uint8, u8(x.cadence)],
      [5, T.uint32, u32(covered == null ? null : covered * 100)], [6, T.uint16, mmps(num(x.speed))]]]
  })
  const totals = [
    [9, T.uint32, u32(s.distanceM == null ? null : s.distanceM * 100)],
    [253, T.uint32, end], [2, T.uint32, start], [7, T.uint32, elapsedMs], [8, T.uint32, timerMs],
    [0, T.enum, EVENT.lap], [1, T.enum, TYPE.stop],
  ]
  const messages = [
    [0, MSG.fileId, [[0, T.enum, 4], [1, T.uint16, 255], [2, T.uint16, 0], [3, T.uint32z, start || 1], [4, T.uint32, start]]], // activity, development
    [1, MSG.event, [[253, T.uint32, start], [0, T.enum, EVENT.timer], [1, T.enum, TYPE.start]]],
    ...records,
    [1, MSG.event, [[253, T.uint32, end], [0, T.enum, EVENT.timer], [1, T.enum, TYPE.stopAll]]],
    [3, MSG.lap, [...totals.map(f => (f[0] === 0 ? [0, T.enum, 9] : f)), // event: lap
      [19, T.uint16, u16(s.avgPower)], [20, T.uint16, u16(s.maxPower)], [15, T.uint8, u8(s.avgHr)], [16, T.uint8, u8(s.maxHr)], [17, T.uint8, u8(s.avgCadence)], [13, T.uint16, mmps(s.avgSpeed)], [14, T.uint16, mmps(s.maxSpeed)]]],
    [4, MSG.session, [...totals.map(f => (f[0] === 0 ? [0, T.enum, 8] : f)), // event: session
      [5, T.enum, SPORT.cycling], [6, T.enum, SUB_SPORT.indoorCycling],
      [20, T.uint16, u16(s.avgPower)], [21, T.uint16, u16(s.maxPower)], [16, T.uint8, u8(s.avgHr)], [17, T.uint8, u8(s.maxHr)], [18, T.uint8, u8(s.avgCadence)],
      [34, T.uint16, u16(s.np)], [35, T.uint16, u16(s.tss != null ? s.tss * 10 : null)], [36, T.uint16, u16(s.intensityFactor != null ? s.intensityFactor * 1000 : null)],
      [14, T.uint16, mmps(s.avgSpeed)], [15, T.uint16, mmps(s.maxSpeed)],
      [25, T.uint16, 0], [26, T.uint16, 1]]],
    [5, MSG.activity, [[253, T.uint32, end], [0, T.uint32, timerMs], [1, T.uint16, 1], [2, T.enum, 0], [3, T.enum, EVENT.activity], [4, T.enum, TYPE.stop]]],
  ]
  return fitFile(messages)
}

export const fitFileName = (name, startMs) => {
  const d = new Date(startMs)
  const stamp = `${toIsoDate(d)}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`
  const slug = (name || 'ride').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ride'
  return `cadenceiq-${stamp}-${slug}.fit`
}
