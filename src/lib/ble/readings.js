// What smart trainers and sensors send over Bluetooth (CIQ-198), read into plain numbers. Pure:
// every function takes a DataView (what Web Bluetooth hands over) and returns an object, so the
// tests feed them bytes laid out as the Bluetooth SIG specifications define them.
//
// Indoor Bike Data      (FTMS 1.0, 0x2AD2)  power, cadence, speed, heart rate from the trainer
// Cycling Power Measure (CPS 1.1, 0x2A63)   power, pedal balance, crank revolutions
// CSC Measurement       (CSCS 1.0, 0x2A5B)  wheel and crank revolutions
// Heart Rate Measure    (HRS 1.0, 0x2A37)   heart rate, RR intervals
// Fitness Machine Feature (0x2ACC)          what the trainer measures and can be told to hold
// Multi-byte fields are little-endian.

const bit = (flags, n) => (flags & (1 << n)) !== 0

// A reader that walks a DataView field by field.
function cursor(view) {
  let at = 0
  const take = (size, read) => {
    if (at + size > view.byteLength) throw new RangeError('message too short')
    const v = read(at)
    at += size
    return v
  }
  return {
    u8: () => take(1, i => view.getUint8(i)),
    u16: () => take(2, i => view.getUint16(i, true)),
    s16: () => take(2, i => view.getInt16(i, true)),
    u24: () => take(3, i => view.getUint16(i, true) + (view.getUint8(i + 2) << 16)),
    u32: () => take(4, i => view.getUint32(i, true)),
    skip: n => take(n, () => null),
    left: () => view.byteLength - at,
  }
}

// Indoor Bike Data. Flag bit 0 ("More Data") is inverted: instantaneous speed is there when it's 0.
export function parseIndoorBikeData(view) {
  const c = cursor(view)
  const flags = c.u16()
  const out = {}
  if (!bit(flags, 0)) out.speedKmh = c.u16() / 100
  if (bit(flags, 1)) c.skip(2) // average speed
  if (bit(flags, 2)) out.cadence = c.u16() / 2
  if (bit(flags, 3)) c.skip(2) // average cadence
  if (bit(flags, 4)) out.distanceM = c.u24()
  if (bit(flags, 5)) out.resistance = c.s16()
  if (bit(flags, 6)) out.power = c.s16()
  if (bit(flags, 7)) c.skip(2) // average power
  if (bit(flags, 8)) c.skip(5) // energy: total, per hour, per minute
  if (bit(flags, 9)) out.hr = c.u8()
  if (bit(flags, 10)) c.skip(1) // metabolic equivalent
  if (bit(flags, 11)) out.elapsedS = c.u16()
  return out
}

// Cycling Power Measurement: instantaneous power always; crank data when the meter sends it.
export function parseCyclingPower(view) {
  const c = cursor(view)
  const flags = c.u16()
  const out = { power: c.s16() }
  if (bit(flags, 0)) out.balance = c.u8() / 2 // % from the reference pedal (bit 1 says which)
  if (bit(flags, 2)) c.skip(2) // accumulated torque
  if (bit(flags, 4)) c.skip(6) // wheel revolutions + event time
  if (bit(flags, 5)) out.crank = { revs: c.u16(), time: c.u16() } // time in 1/1024 s
  return out
}

// Speed and cadence sensor: cumulative revolutions with the time of the last one (1/1024 s).
export function parseCsc(view) {
  const c = cursor(view)
  const flags = c.u8()
  const out = {}
  if (bit(flags, 0)) out.wheel = { revs: c.u32(), time: c.u16() }
  if (bit(flags, 1)) out.crank = { revs: c.u16(), time: c.u16() }
  return out
}

// Heart Rate Measurement: 8- or 16-bit heart rate, then energy and RR intervals (1/1024 s).
export function parseHeartRate(view) {
  const c = cursor(view)
  const flags = c.u8()
  const out = { hr: bit(flags, 0) ? c.u16() : c.u8() }
  if (bit(flags, 3)) c.skip(2) // energy expended
  if (bit(flags, 4)) {
    out.rr = []
    while (c.left() >= 2) out.rr.push(Math.round((c.u16() / 1024) * 1000)) // ms
  }
  return out
}

// Fitness Machine Feature: what the trainer measures, and what it can be set to hold.
export function parseFtmsFeatures(view) {
  const c = cursor(view)
  const machine = c.u32()
  const target = c.u32()
  return {
    cadence: bit(machine, 1),
    heartRate: bit(machine, 10),
    power: bit(machine, 14),
    resistance: bit(target, 2),
    erg: bit(target, 3),        // Set Target Power: holds the watts (ERG mode)
    simulation: bit(target, 13), // Indoor Bike Simulation: gradient, wind
    spinDown: bit(target, 15),
  }
}

// Revolutions per minute between two cumulative samples { revs, time } of a 16-bit counter and a
// 16-bit clock in 1/1024 s, both wrapping. null when no new revolution happened in between.
export function revRate(prev, cur, { revWrap = 0x10000, timeWrap = 0x10000, ticksPerSecond = 1024 } = {}) {
  if (!prev || !cur) return null
  const revs = (cur.revs - prev.revs + revWrap) % revWrap
  const ticks = (cur.time - prev.time + timeWrap) % timeWrap
  if (ticks === 0 || revs === 0) return null
  const rpm = revs / (ticks / ticksPerSecond) * 60
  return rpm > 0 && rpm < 250 ? Math.round(rpm) : null // anything else is a glitch or a reset
}

// Cadence from crank revolutions, for sensors that only count them. A sensor repeats the last
// event while no new revolution comes, so the last cadence holds for HOLD_MS, then it's 0.
export const HOLD_MS = 2500

export function cadenceTracker() {
  let last = null // { revs, time }
  let rpm = null
  let changedAt = null
  return (crank, nowMs) => {
    if (!crank) return null
    const fresh = last && (crank.revs !== last.revs || crank.time !== last.time)
    if (fresh) {
      const r = revRate(last, crank)
      if (r != null) { rpm = r; changedAt = nowMs }
    }
    if (!last || fresh) last = crank
    if (rpm != null && changedAt != null && nowMs - changedAt > HOLD_MS) rpm = 0
    return rpm
  }
}
