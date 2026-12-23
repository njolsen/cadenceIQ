// The trainer test (CIQ-203): one set ride for beta testers on different trainer brands, so ERG
// can be compared brand by brand. Short sprints (does the trainer catch a big jump?), a long steady
// block (does it hold?) and a ramp (does it follow small steps?), then a report the tester sends
// with Feedback. Pure, no React.
import { inRange } from './stepAnalysis'

export const TRAINER_TEST = {
  WARMUP: [{ min: 5, share: 0.5 }, { min: 3, share: 0.65 }],
  SPRINTS: 5, SPRINT_S: 15, SPRINT_SHARE: 1.5, SPRINT_REST_S: 45, REST_SHARE: 0.5,
  STEADY_MIN: 8, STEADY_SHARE: 0.75,
  RAMP_FROM: 0.6, RAMP_TO: 1.1, RAMP_STEP: 0.1, RAMP_STEP_MIN: 1,
  COOLDOWN_MIN: 5, COOLDOWN_SHARE: 0.45,
  SETTLE_RUN: 3,      // a step has settled once this many seconds in a row are in range
  OVERSHOOT_S: 10,    // overshoot is read in each step's first seconds
  GOOD: { inRange: 0.7, settleS: 6, sprintSettleS: 8, overshoot: 0.15 },
}

const T = TRAINER_TEST
const steady = (min, share) => ({ type: 'steady', durationMin: min, ftpPct: Math.round(share * 100) })

// The test as builder blocks, with which ride steps belong to which part (steps = blocks here,
// one step each). Ridden like any workout: needs an FTP for ERG.
export function trainerTestWorkout() {
  const blocks = [], sections = []
  const add = (key, label, list) => {
    const from = blocks.length
    blocks.push(...list)
    sections.push({ key, label, from, to: blocks.length - 1 })
  }
  add('warmup', 'Warm-up', T.WARMUP.map(w => steady(w.min, w.share)))
  add('sprints', 'Sprints', Array.from({ length: T.SPRINTS }, () => [steady(T.SPRINT_S / 60, T.SPRINT_SHARE), steady(T.SPRINT_REST_S / 60, T.REST_SHARE)]).flat())
  add('steady', 'Long steady', [steady(T.STEADY_MIN, T.STEADY_SHARE)])
  const ramp = []
  for (let v = T.RAMP_FROM; v <= T.RAMP_TO + 1e-9; v += T.RAMP_STEP) ramp.push(steady(T.RAMP_STEP_MIN, v))
  add('ramp', 'Ramp', ramp)
  add('cooldown', 'Cool-down', [steady(T.COOLDOWN_MIN, T.COOLDOWN_SHARE)])
  const minutes = blocks.reduce((s, b) => s + b.durationMin, 0)
  return { id: null, name: 'Trainer test', trainerTest: { sections }, blocks, minutes }
}

export const isTrainerTest = workout => Boolean(workout?.trainerTest?.sections)

// The trainer's details kept with the ride: its name, what it says it takes, and how often the
// connection dropped (count, seconds without it). Only numbers and the device's own name.
export function trainerInfo(trainer, dropsAtStart = null) {
  if (!trainer?.name) return null
  const f = trainer.features ?? {}
  const d = trainer.drops ?? { count: 0, seconds: 0 }
  const s = dropsAtStart ?? { count: 0, seconds: 0 }
  return {
    name: String(trainer.name).slice(0, 60),
    erg: Boolean(f.erg), simulation: Boolean(f.simulation), resistance: Boolean(f.resistance), spinDown: Boolean(f.spinDown),
    control: trainer.control === true,
    dropouts: Math.max(0, (d.count ?? 0) - (s.count ?? 0)),
    dropSeconds: Math.max(0, Math.round((d.seconds ?? 0) - (s.seconds ?? 0))),
  }
}

const median = xs => {
  if (!xs.length) return null
  const a = [...xs].sort((x, y) => x - y), m = Math.floor(a.length / 2)
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}

// One step's seconds (in order): how long until it settled, and its overshoot past the target.
function stepResponse(secs) {
  const target = secs.find(x => Number.isFinite(x.target))?.target
  if (!(target > 0)) return null
  let run = 0, settle = null
  secs.forEach((x, i) => {
    run = Number.isFinite(x.power) && inRange(x.power, target) ? run + 1 : 0
    if (settle == null && run >= T.SETTLE_RUN) settle = i - T.SETTLE_RUN + 1
  })
  // Overshoot: how far past the target it went once it first got there (a step down's late
  // seconds at the old watts are lag, not overshoot).
  const reached = secs.findIndex(x => Number.isFinite(x.power) && inRange(x.power, target))
  const early = reached < 0 ? [] : secs.slice(reached, T.OVERSHOOT_S).map(x => x.power).filter(Number.isFinite)
  const over = early.length ? Math.max(0, (Math.max(...early) - target) / target) : null
  return { settle: settle ?? secs.length, over, settled: settle != null }
}

// → { sections: [{ key, label, inRange, settleS, overshoot, verdict }], trainer, ok } or null.
//   inRange 0–1 (share of seconds within ±5% / 10 W), settleS = median seconds for a step to
//   settle, overshoot = the largest share above target early in a step; verdict good / check / null.
export function trainerReport({ workout, samples, trainer = null }) {
  if (!isTrainerTest(workout) || !samples?.length) return null
  const byStep = new Map()
  for (const x of samples) {
    if (x.step == null) continue
    if (!byStep.has(x.step)) byStep.set(x.step, [])
    byStep.get(x.step).push(x)
  }
  const sections = workout.trainerTest.sections.filter(s => s.key !== 'warmup' && s.key !== 'cooldown').map(sec => {
    let n = 0, inN = 0
    const settles = [], overs = []
    for (let i = sec.from; i <= sec.to; i++) {
      const secs = byStep.get(i) ?? []
      for (const x of secs) {
        if (!Number.isFinite(x.power) || !Number.isFinite(x.target)) continue
        n += 1
        if (inRange(x.power, x.target)) inN += 1
      }
      const r = secs.length ? stepResponse(secs) : null
      // Only a step up is a fair read of how fast it catches up (the rests after sprints drop).
      if (r && (sec.key !== 'sprints' || (i - sec.from) % 2 === 0)) { settles.push(r.settle); if (r.over != null) overs.push(r.over) }
    }
    const share = n ? inN / n : null
    const settleS = median(settles)
    const overshoot = overs.length ? Math.max(...overs) : null
    const settleMax = sec.key === 'sprints' ? T.GOOD.sprintSettleS : T.GOOD.settleS
    // Sprints are judged on catching up, not on time in range (15 s is mostly the climb to target).
    const verdict = share == null ? null
      : (sec.key === 'sprints' || share >= T.GOOD.inRange) && settleS != null && settleS <= settleMax && (overshoot ?? 0) <= T.GOOD.overshoot ? 'good' : 'check'
    return { key: sec.key, label: sec.label, inRange: share, settleS, overshoot, verdict }
  })
  const ridden = sections.filter(s => s.verdict)
  return { sections, trainer, ok: ridden.length > 0 && ridden.every(s => s.verdict === 'good') && !(trainer?.dropouts > 0) }
}

const pct = v => (v == null ? '—' : `${Math.round(v * 100)}%`)

// One line per part, for the screen and the note sent with Feedback.
export function sectionLine(s) {
  if (!s.verdict) return `${s.label}: not ridden`
  const parts = [s.key === 'sprints' ? null : `${pct(s.inRange)} in range`, s.settleS != null ? `settles in ${Math.round(s.settleS)} s` : null, s.overshoot ? `overshoots ${pct(s.overshoot)}` : null]
  return `${s.label}: ${parts.filter(Boolean).join(', ')}`
}

// The note the tester sends with Feedback: no name, no ride data beyond these numbers.
export function reportNote(report, { feel = '' } = {}) {
  if (!report) return ''
  const t = report.trainer
  const modes = t ? ['erg', 'simulation', 'resistance', 'spinDown'].filter(k => t[k]).map(k => ({ erg: 'ERG', simulation: 'gradient', resistance: 'resistance', spinDown: 'spin-down' })[k]) : []
  return [
    'Trainer test (CIQ-203)',
    t ? `Trainer: ${t.name}${modes.length ? ` (${modes.join(', ')})` : ''}${t.control ? '' : ', takes no commands'}` : 'Trainer: not connected',
    t ? `Dropouts: ${t.dropouts}${t.dropouts ? ` (${t.dropSeconds} s without it)` : ''}` : null,
    ...report.sections.map(sectionLine),
    `How ERG felt: ${feel.trim() || '(add a line)'}`,
  ].filter(Boolean).join('\n')
}
