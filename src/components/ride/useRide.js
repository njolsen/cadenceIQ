import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useDevices } from '../../context/DevicesContext'
import { isStale } from '../../lib/ble/devices'
import { addZoneSecond } from '../../lib/ride/rideZones'
import { addDomainSecond, domainOf } from '../../lib/ride/fueling'
import { addEffortSecond } from '../../lib/cpTest'
import { addSecond, backTo, pedaling, clampBias, combine, emptyStats, RIDE, rideLength, rideSteps, skipTo, stepAt, targetWatts } from '../../lib/ride/ride'

// One ride of a workout (CIQ-199): the clock, the numbers, ERG and the screen kept awake.
// The clock runs once a second while riding and only while the rider pedals (power above 0,
// `pedaling()`): at 0 W the interval waits, and it stops when the trainer it started with drops
// (it picks up again when the trainer is back or the pedals turn). Each second it runs is kept as
// a sample ({ t, power, hr, cadence, step, target }) for saving the ride (CIQ-200: record()), and counted into
// the rider's power and heart rate zones (CIQ-211: zones = { power, hr }, each [{ low, high }] or null)
// and, with a lab test switched on (CIQ-217: zones.lt = rideThresholds()), into below LT1 / between / above LT2.
// Steps listed in workout.free (the critical power test's all-out efforts, CIQ-218) are ridden
// without ERG and with no target; each step's power is totalled in `steps` ({ [index]: { sum, n } }).
// → everything the ride view draws.
export default function useRide(workout, ftp, zones = {}) {
  const { devices, erg, releaseErg } = useDevices()
  const steps = useMemo(() => rideSteps(workout.blocks), [workout.blocks])
  const length = rideLength(steps)
  const samples = useRef([])
  const times = useRef({ start: null, end: null })
  const [s, setS] = useState({ started: false, paused: false, ended: false, t: 0, bias: 100, ergOn: true, stats: emptyStats(), withTrainer: false, inZone: { power: [], hr: [] }, inDomain: {}, byStep: {} })

  const trainer = devices.trainer
  const trainerLost = s.withTrainer && trainer?.state !== 'connected'
  const done = s.started && (s.ended || s.t >= length)
  const running = s.started && !s.paused && !done && !trainerLost
  const where = stepAt(steps, s.t)
  // ERG needs a trainer that takes commands and says it can hold a target power.
  const canErg = Boolean(trainer?.control) && trainer?.features?.erg !== false && trainer?.state === 'connected' && ftp > 0
  const free = Boolean(workout.free?.includes(where.step?.index)) && !where.done
  const ergActive = canErg && s.ergOn && !free
  const target = free ? null : targetWatts(where.step, ftp, s.bias)

  // A clock for the live numbers' freshness, while the view is open.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // What every connected device says at `at`; a stale one counts as missing.
  const readingAt = at => {
    const fresh = k => (devices[k] && !isStale(devices[k].at, at) ? devices[k].reading : null)
    return combine({ trainer: fresh('trainer'), power: fresh('power'), cadence: fresh('cadence'), hr: fresh('hr') })
  }
  // What was ridden, kept when the ride ends (for the summary and saving it).
  const snapshot = () => ({
    startMs: times.current.start,
    endMs: times.current.end ?? Date.now(),
    samples: samples.current.slice(),
    steps: steps.map(x => ({ dur: x.dur, v: x.v })),
    devices: Object.values(devices).filter(d => d?.state === 'connected').map(d => d.name),
  })
  const tick = useEffectEvent(() => {
    const reading = readingAt(Date.now())
    if (!pedaling(reading)) return
    const at = Date.now()
    samples.current.push({ t: at, power: reading.power ?? null, hr: reading.hr ?? null, cadence: reading.cadence ?? null, step: where.step?.index ?? null, target })
    const finished = s.t + 1 >= length
    if (finished) times.current.end = at
    setS(p => ({
      ...p, t: p.t + 1, stats: addSecond(p.stats, reading),
      inZone: { power: addZoneSecond(p.inZone.power, zones.power, reading.power), hr: addZoneSecond(p.inZone.hr, zones.hr, reading.hr) },
      inDomain: zones.lt ? addDomainSecond(p.inDomain, domainOf({ power: reading.power, hr: reading.hr }, zones.lt)) : p.inDomain,
      byStep: addEffortSecond(p.byStep, where.step?.index, reading.power),
      ...(finished ? { record: snapshot() } : {}),
    }))
  })
  useEffect(() => {
    if (!running) return
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [running])

  // ERG: send the step's watts whenever it changes or the trainer comes back, and again every
  // RIDE.ERG_RESEND_MS, so a write the trainer missed, a reset or another app taking over recovers.
  const ergBeat = Math.floor(now / RIDE.ERG_RESEND_MS)
  useEffect(() => {
    if (ergActive && s.started && !done && target != null) erg(target)
  }, [ergActive, s.started, done, target, trainer?.state, erg, ergBeat])
  useEffect(() => {
    if (done || (s.started && (!s.ergOn || free))) releaseErg()
  }, [done, s.started, s.ergOn, free, releaseErg])
  useEffect(() => () => { releaseErg() }, [releaseErg])

  // Keep the screen on while the ride view is open (where the browser can).
  useEffect(() => {
    if (!s.started || done || !navigator.wakeLock) return
    let lock = null, live = true
    const take = () => navigator.wakeLock.request('screen').then(l => { if (live) lock = l; else l.release() }).catch(() => {})
    const back = () => { if (document.visibilityState === 'visible') take() }
    take()
    document.addEventListener('visibilitychange', back)
    return () => { live = false; document.removeEventListener('visibilitychange', back); lock?.release().catch(() => {}) }
  }, [s.started, done])

  const live = readingAt(now)
  return {
    steps, length, where, target, free, freeSteps: workout.free ?? [], running, done, trainerLost, canErg, ergActive,
    ergProblem: ergActive && s.started && !done && trainer?.erg?.ok === false ? trainer.erg.reason : null,
    coasting: running && !pedaling(live),
    record: s.record ?? null,
    t: s.t, started: s.started, paused: s.paused, bias: s.bias, ergOn: s.ergOn, stats: s.stats, inZone: s.inZone, inDomain: s.inDomain, byStep: s.byStep,
    live,
    start: () => {
      times.current = { start: Date.now(), end: null }
      samples.current = []
      setS(p => ({ ...p, started: true, withTrainer: trainer?.state === 'connected' }))
    },
    togglePause: () => setS(p => ({ ...p, paused: !p.paused })),
    skip: () => {
      // Skipping the last step ends the ride: keep what was ridden.
      const last = skipTo(steps, s.t) >= length
      if (last) times.current.end ??= Date.now()
      const record = last ? snapshot() : null
      setS(p => ({ ...p, t: skipTo(steps, p.t), ...(record ? { record: p.record ?? record } : {}) }))
    },
    back: () => setS(p => ({ ...p, t: backTo(steps, p.t) })),
    // To the start of step i (the lactate test's End test → the cool-down, CIQ-216).
    toStep: i => setS(p => (steps[i] && steps[i].start > p.t ? { ...p, t: steps[i].start } : p)),
    easier: () => setS(p => ({ ...p, bias: clampBias(p.bias - RIDE.BIAS_STEP) })),
    harder: () => setS(p => ({ ...p, bias: clampBias(p.bias + RIDE.BIAS_STEP) })),
    toggleErg: () => setS(p => ({ ...p, ergOn: !p.ergOn })),
    end: () => {
      times.current.end ??= Date.now()
      const record = snapshot()
      setS(p => ({ ...p, ended: true, record: p.record ?? record }))
    },
  }
}
