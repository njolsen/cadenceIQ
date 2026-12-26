import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useDevices } from '../../context/DevicesContext'
import { isStale } from '../../lib/ble/devices'
import { trainerInfo } from '../../lib/ride/trainerTest'
import { addZoneSecond } from '../../lib/ride/rideZones'
import { changeStep, insertAfter, layoutSteps, removeStep, repeatInterval } from '../../lib/ride/editSteps'
import { addEffortSecond } from '../../lib/cpTest'
import { addSecond, backTo, pedaling, clampBias, clampHold, combine, emptyStats, RIDE, rideLength, rideSteps, ergWatts, skipTo, stepAt, targetWatts } from '../../lib/ride/ride'
import { calibrating as isCalibrating } from '../../lib/ble/calibration'
import { TRAINER, clampGrade, clampLevel, trainerLevel, trainerModes } from '../../lib/ride/trainerMode'
import { advanceSpeed } from '../../lib/ride/speed'
import { gradeAt } from '../../lib/ride/routeRide'
import { NATIVE, keepScreenOn } from '../../lib/native'

// One ride of a workout (CIQ-199): the clock, the numbers, ERG and the screen kept awake.
// The clock runs once a second while riding and only while the rider pedals (power above 0,
// `pedaling()`): at 0 W the interval waits, and it stops when the trainer drops (it picks up again
// when the trainer is back or the pedals turn) or nothing is connected any more. Each second it runs is kept as
// a sample ({ t, power, hr, cadence, step, target, speed }) for saving the ride (CIQ-200: record()), and counted into
// the rider's power and heart rate zones (CIQ-211: zones = { power, hr }, each [{ low, high }] or null).
// The steps can change while riding (CIQ-227: `edit`, lib/ride/editSteps.js); each keeps its id, so
// what's ridden stays with its step. A free ride (CIQ-228: workout.openEnded) has no steps and no
// end: it has laps, and a target only while the rider holds set watts (`hold`).
// trace = every second ridden, for the views (CIQ-229, lib/ride/trace.js).
// Steps listed in workout.free (the critical power test's all-out efforts, CIQ-218) are ridden
// without ERG and with no target; each step's power is totalled in `steps` ({ [index]: { sum, n } }).
// CIQ-202: how the trainer is driven (`mode`): a free ride picks free (nothing), ERG (`hold` watts),
// gradient (`grade` %) or resistance (`level` % of the trainer's range), each changed with − / +; a
// workout rides ERG, and its by-feel steps (step.feel) on the gradient. Nothing is sent while the
// trainer calibrates. speed (m/s) and distanceM are worked out from power, the gradient ridden (flat
// but in gradient mode) and the rider's weight (kg), as on the road (CIQ-273, lib/ride/speed.js);
// null until there's power.
// A route (CIQ-305, lib/ride/routeRide.js, a free ride only) sets the gradient from the distance
// ridden: the ride starts in gradient mode and speed climbs and descends with it in any mode.
// → everything the ride view draws.
export default function useRide(workout, ftp, zones = {}, { weightKg = null, route = null } = {}) {
  const { devices, drive, releaseErg, resetAverage } = useDevices()
  const open = Boolean(workout.openEnded)
  const samples = useRef([])
  const times = useRef({ start: null, end: null })
  const dropsAt = useRef(null) // the trainer's dropouts when the ride started (CIQ-203)
  const [s, setS] = useState(() => ({
    steps: layoutSteps(rideSteps(workout.blocks)), started: false, paused: false, ended: false, t: 0, bias: 100, ergOn: true,
    stats: emptyStats(), inZone: { power: [], hr: [] }, byStep: {}, trace: [], lap: 0, hold: null,
    mode: 'free', grade: 0, level: TRAINER.START_LEVEL, speed: null, distanceM: null,
  }))
  const { steps } = s
  const length = open ? null : rideLength(steps)

  const trainer = devices.trainer
  // Dropped, not disconnected on purpose in the menu (then the ride carries on with what's left).
  const trainerLost = s.started && ['reconnecting', 'lost'].includes(trainer?.state)
  const noDevice = s.started && !Object.values(devices).some(d => d?.state === 'connected')
  const done = s.started && (s.ended || (!open && s.t >= length))
  const running = s.started && !s.paused && !done && !trainerLost && !noDevice
  const where = open ? { step: null, next: null, into: 0, left: null, done: false } : stepAt(steps, s.t)
  // ERG needs a trainer that takes commands and says it can hold a target power.
  const canErg = Boolean(trainer?.control) && trainer?.features?.erg !== false && trainer?.state === 'connected' && (open || ftp > 0)
  const free = Boolean(workout.free?.includes(where.step?.index)) && !where.done
  const feel = !open && Boolean(where.step?.feel) && !where.done
  // What this trainer takes (lib/ride/trainerMode.js), while it's connected.
  const modes = trainer?.state === 'connected' ? trainerModes(trainer.features, trainer.control).filter(m => m.key !== 'erg' || canErg) : []
  const can = key => modes.some(m => m.key === key)
  const hold = open && s.mode === 'erg' ? s.hold : null
  const target = open ? hold : free ? null : targetWatts(where.step, ftp, s.bias)
  const ergActive = canErg && (open ? s.mode === 'erg' && hold != null : s.ergOn && !free && !feel && target != null)
  const calibrating = isCalibrating(trainer?.calibration)
  const grade = route ? gradeAt(route, s.distanceM ?? 0) : s.grade
  // What drives the trainer now: ERG, a gradient, a resistance level, or nothing ('free').
  const mode = open ? (s.mode === 'erg' ? (ergActive ? 'erg' : 'free') : can(s.mode) ? s.mode : 'free')
    : feel && can('gradient') ? 'gradient' : ergActive ? 'erg' : 'free'
  // What the trainer is told: the next step's watts a moment early (RIDE.ERG_LEAD_S), unless that step is free or by feel.
  const notErg = [...(workout.free ?? []), ...steps.filter(st => st.feel).map(st => st.index)]
  const held = open ? hold : ergWatts(steps, s.t, ftp, s.bias, notErg)
  const command = mode === 'erg' && held != null ? { mode: 'erg', watts: held }
    : mode === 'gradient' ? { mode: 'gradient', grade }
      : mode === 'resistance' ? { mode: 'resistance', level: trainerLevel(s.level, trainer?.range) } : null
  const commandKey = command ? JSON.stringify(command) : null
  const seg = open ? s.lap : where.step?.id ?? null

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
  // A second's step is kept by id and saved as the step's place in the workout as it ended up; a
  // free ride's laps are saved as steps without a target.
  const snapshot = () => ({
    startMs: times.current.start,
    endMs: times.current.end ?? Date.now(),
    samples: samples.current.map(({ seg: id, ...x }) => ({ ...x, step: open ? id : steps.find(st => st.id === id)?.index ?? null })),
    steps: open
      ? Array.from({ length: s.lap + 1 }, (_, i) => ({ dur: samples.current.filter(x => x.seg === i).length, v: 0 }))
      : steps.map(x => ({ dur: x.dur, v: x.v })),
    devices: Object.values(devices).filter(d => d?.state === 'connected').map(d => d.name),
    trainer: trainerInfo(trainer, dropsAt.current),
  })
  const tick = useEffectEvent(() => {
    const reading = readingAt(Date.now())
    if (!pedaling(reading)) return
    const at = Date.now()
    // A second without a power reading covers no distance, and keeps the speed for the next one.
    const speed = reading.power == null ? null : advanceSpeed(s.speed, reading.power, route || mode === 'gradient' ? grade : 0, weightKg)
    samples.current.push({ t: at, power: reading.power ?? null, hr: reading.hr ?? null, cadence: reading.cadence ?? null, seg, target, speed })
    const finished = !open && s.t + 1 >= length
    if (finished) times.current.end = at
    setS(p => ({
      ...p, t: p.t + 1, stats: addSecond(p.stats, reading),
      ...(speed != null && { speed, distanceM: (p.distanceM ?? 0) + speed }),
      inZone: { power: addZoneSecond(p.inZone.power, zones.power, reading.power), hr: addZoneSecond(p.inZone.hr, zones.hr, reading.hr) },
      trace: [...p.trace, { t: p.t, seg, power: reading.power ?? null, hr: reading.hr ?? null, target }],
      byStep: addEffortSecond(p.byStep, where.step?.index, reading.power),
      ...(finished ? { record: snapshot() } : {}),
    }))
  })
  useEffect(() => {
    if (!running) return
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [running])

  // Drive the trainer: send the command whenever it changes or the trainer comes back, and again every
  // RIDE.ERG_RESEND_MS, so a write the trainer missed, a reset or another app taking over recovers.
  const ergBeat = Math.floor(now / RIDE.ERG_RESEND_MS)
  useEffect(() => {
    if (commandKey && s.started && !done && !calibrating) drive(JSON.parse(commandKey))
  }, [commandKey, s.started, done, calibrating, trainer?.state, drive, ergBeat])
  // A new step: the 3 s power average starts again, so the big number doesn't trail the change.
  useEffect(() => { resetAverage() }, [seg, resetAverage])
  // Let the trainer go when ERG is off, and keep trying until it has (a drop, a write it missed).
  useEffect(() => {
    if (!calibrating && (done || (s.started && mode === 'free'))) releaseErg()
  }, [done, s.started, mode, calibrating, releaseErg, trainer?.state, ergBeat])
  useEffect(() => () => { releaseErg() }, [releaseErg])

  // Keep the screen on while the ride view is open (where the browser can; in the iPhone app the
  // KeepAwake plugin, CIQ-204).
  useEffect(() => {
    if (!s.started || done) return
    if (NATIVE) return keepScreenOn()
    if (!navigator.wakeLock) return
    let lock = null, live = true
    const take = () => navigator.wakeLock.request('screen').then(l => { if (live) lock = l; else l.release() }).catch(() => {})
    const back = () => { if (document.visibilityState === 'visible') take() }
    take()
    document.addEventListener('visibilitychange', back)
    return () => { live = false; document.removeEventListener('visibilitychange', back); lock?.release().catch(() => {}) }
  }, [s.started, done])

  const live = readingAt(now)
  const edit = fn => setS(p => ({ ...p, steps: fn(p.steps, p.t) }))
  return {
    open, steps, length, where, seg, target, free, freeSteps: workout.free ?? [], running, done, trainerLost, noDevice, canErg, ergActive,
    ergProblem: mode !== 'free' && s.started && !done && !calibrating && trainer?.erg?.ok === false ? trainer.erg.reason : null,
    mode, modes, grade, route, level: s.level, calibrating, feel,
    speed: s.speed, distanceM: s.distanceM,
    coasting: running && !pedaling(live),
    record: s.record ?? null,
    t: s.t, started: s.started, paused: s.paused, bias: s.bias, ergOn: s.ergOn, stats: s.stats, inZone: s.inZone, byStep: s.byStep,
    trace: s.trace, lap: s.lap, hold, seconds: s.stats.seconds,
    live,
    start: () => {
      times.current = { start: Date.now(), end: null }
      dropsAt.current = trainer?.drops ?? null
      samples.current = []
      setS(p => ({ ...p, started: true, ...(route ? { mode: 'gradient' } : {}) }))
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
    // The workout, changed while riding (CIQ-227). Tests with fixed steps don't offer it.
    plannedLength: rideLength(rideSteps(workout.blocks)),
    canEdit: !open && !workout.free && !workout.lactate,
    editStep: (id, change) => edit((st, t) => changeStep(st, id, change, t)),
    removeStep: id => edit((st, t) => removeStep(st, id, t)),
    repeatInterval: id => edit(st => repeatInterval(st, id)),
    addStep: (step, after = null) => edit(st => insertAfter(st, after, [step])),
    // A free ride: a new lap once this one has something in it, and watts for ERG to hold (null lets go).
    newLap: () => setS(p => (p.trace.at(-1)?.seg === p.lap ? { ...p, lap: p.lap + 1 } : p)),
    setHold: watts => setS(p => ({ ...p, hold: watts == null ? null : clampHold(watts), mode: watts == null ? 'free' : 'erg', ergOn: true })),
    // A free ride's mode (CIQ-202); ERG starts at the power being ridden.
    setMode: (key, watts = null) => setS(p => ({ ...p, mode: key, ...(key === 'erg' ? { hold: clampHold(watts ?? p.hold ?? 120) } : {}) })),
    setGrade: g => setS(p => ({ ...p, grade: clampGrade(g) })),
    setLevel: l => setS(p => ({ ...p, level: clampLevel(l) })),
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
