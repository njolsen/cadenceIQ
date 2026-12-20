import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import { useDevices } from '../../context/DevicesContext'
import { isStale } from '../../lib/ble/devices'
import { addSecond, backTo, pedaling, clampBias, combine, emptyStats, RIDE, rideLength, rideSteps, skipTo, stepAt, targetWatts } from '../../lib/ride/ride'

// One ride of a workout (CIQ-199): the clock, the numbers, ERG and the screen kept awake.
// The clock runs once a second while riding and only while the rider pedals (power above 0,
// `pedaling()`): at 0 W the interval waits, and it stops when the trainer it started with drops
// (it picks up again when the trainer is back or the pedals turn). → everything the ride view draws.
export default function useRide(workout, ftp) {
  const { devices, erg, releaseErg } = useDevices()
  const steps = useMemo(() => rideSteps(workout.blocks), [workout.blocks])
  const length = rideLength(steps)
  const [s, setS] = useState({ started: false, paused: false, ended: false, t: 0, bias: 100, ergOn: true, stats: emptyStats(), withTrainer: false })

  const trainer = devices.trainer
  const trainerLost = s.withTrainer && trainer?.state !== 'connected'
  const done = s.started && (s.ended || s.t >= length)
  const running = s.started && !s.paused && !done && !trainerLost
  const where = stepAt(steps, s.t)
  const canErg = Boolean(trainer?.control) && trainer?.state === 'connected' && ftp > 0
  const ergActive = canErg && s.ergOn
  const target = targetWatts(where.step, ftp, s.bias)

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
  const tick = useEffectEvent(() => {
    const reading = readingAt(Date.now())
    if (!pedaling(reading)) return
    setS(p => ({ ...p, t: p.t + 1, stats: addSecond(p.stats, reading) }))
  })
  useEffect(() => {
    if (!running) return
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [running])

  // ERG: send the step's watts whenever it changes or the trainer comes back.
  useEffect(() => {
    if (ergActive && s.started && !done && target != null) erg(target)
  }, [ergActive, s.started, done, target, trainer?.state, erg])
  useEffect(() => {
    if (done || (s.started && !s.ergOn)) releaseErg()
  }, [done, s.started, s.ergOn, releaseErg])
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
    steps, length, where, target, running, done, trainerLost, canErg, ergActive,
    coasting: running && !pedaling(live),
    t: s.t, started: s.started, paused: s.paused, bias: s.bias, ergOn: s.ergOn, stats: s.stats,
    live,
    start: () => setS(p => ({ ...p, started: true, withTrainer: trainer?.state === 'connected' })),
    togglePause: () => setS(p => ({ ...p, paused: !p.paused })),
    skip: () => setS(p => ({ ...p, t: skipTo(steps, p.t) })),
    back: () => setS(p => ({ ...p, t: backTo(steps, p.t) })),
    easier: () => setS(p => ({ ...p, bias: clampBias(p.bias - RIDE.BIAS_STEP) })),
    harder: () => setS(p => ({ ...p, bias: clampBias(p.bias + RIDE.BIAS_STEP) })),
    toggleErg: () => setS(p => ({ ...p, ergOn: !p.ergOn })),
    end: () => setS(p => ({ ...p, ended: true })),
  }
}
