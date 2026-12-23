import { describe, expect, it } from 'vitest'
import { rideSteps, targetWatts } from './ride'
import { TRAINER_TEST, isTrainerTest, reportNote, sectionLine, trainerInfo, trainerReport, trainerTestWorkout } from './trainerTest'

const FTP = 250
const workout = trainerTestWorkout()
const steps = rideSteps(workout.blocks)

// A ride of the test where each step's power is lag seconds late (at the previous step's target),
// then on target; `power` can bend a step's seconds.
function ride({ lag = 2, power = null } = {}) {
  const out = []
  steps.forEach((st, i) => {
    const target = targetWatts(st, FTP)
    const before = i ? targetWatts(steps[i - 1], FTP) : target
    for (let s = 0; s < st.dur; s++) {
      const p = power?.(st, s, target) ?? (s < lag ? before : target)
      out.push({ t: s * 1000, power: p, step: i, target })
    }
  })
  return out
}

describe('trainerTestWorkout', () => {
  it('lays out warm-up, sprints, steady, ramp and cool-down as one step a block', () => {
    expect(isTrainerTest(workout)).toBe(true)
    expect(steps.length).toBe(workout.blocks.length)
    const keys = workout.trainerTest.sections.map(s => s.key)
    expect(keys).toEqual(['warmup', 'sprints', 'steady', 'ramp', 'cooldown'])
    const sprints = workout.trainerTest.sections[1]
    expect(sprints.to - sprints.from + 1).toBe(TRAINER_TEST.SPRINTS * 2)
    expect(steps[sprints.from].dur).toBe(TRAINER_TEST.SPRINT_S)
    expect(steps[sprints.from].v).toBeCloseTo(1.5)
    const ramp = workout.trainerTest.sections[3]
    expect(steps.slice(ramp.from, ramp.to + 1).map(s => Math.round(s.v * 100))).toEqual([60, 70, 80, 90, 100, 110])
    expect(workout.minutes).toBe(8 + 5 + 8 + 6 + 5)
  })
})

describe('trainerInfo', () => {
  it('keeps the name, modes and dropouts since the start', () => {
    const t = { name: 'KICKR CORE 1234', features: { erg: true, simulation: true, resistance: false, spinDown: true }, control: true, drops: { count: 3, seconds: 20 } }
    expect(trainerInfo(t, { count: 1, seconds: 5 })).toEqual({ name: 'KICKR CORE 1234', erg: true, simulation: true, resistance: false, spinDown: true, control: true, dropouts: 2, dropSeconds: 15 })
    expect(trainerInfo(null)).toBeNull()
    expect(trainerInfo({ name: 'x'.repeat(80) }).name).toHaveLength(60)
  })
})

describe('trainerReport', () => {
  it('reads a trainer that settles in 2 s as good', () => {
    const r = trainerReport({ workout, samples: ride(), trainer: { name: 'T', dropouts: 0 } })
    expect(r.sections.map(s => s.key)).toEqual(['sprints', 'steady', 'ramp'])
    const steady = r.sections[1]
    expect(steady.inRange).toBeGreaterThan(0.95)
    expect(steady.settleS).toBe(2)
    expect(r.sections.every(s => s.verdict === 'good')).toBe(true)
    expect(r.ok).toBe(true)
  })

  it('flags a slow trainer and one that overshoots', () => {
    const slow = trainerReport({ workout, samples: ride({ lag: 12 }) })
    expect(slow.sections.find(s => s.key === 'sprints').settleS).toBe(12)
    expect(slow.sections.find(s => s.key === 'sprints').verdict).toBe('check')
    const over = trainerReport({ workout, samples: ride({ power: (st, s, target) => (s < 1 ? target : s < 4 ? target * 1.3 : target) }) })
    expect(over.sections.find(s => s.key === 'ramp').overshoot).toBeCloseTo(0.3)
    expect(over.ok).toBe(false)
  })

  it('a dropout makes it not ok; an unfinished test leaves parts not ridden', () => {
    expect(trainerReport({ workout, samples: ride(), trainer: { name: 'T', dropouts: 1 } }).ok).toBe(false)
    const part = ride().filter(x => x.step <= workout.trainerTest.sections[1].to)
    const r = trainerReport({ workout, samples: part })
    expect(r.sections.find(s => s.key === 'ramp').verdict).toBeNull()
    expect(sectionLine(r.sections.find(s => s.key === 'ramp'))).toBe('Ramp: not ridden')
    expect(trainerReport({ workout: { name: 'x' }, samples: part })).toBeNull()
  })
})

describe('reportNote', () => {
  it('writes the trainer, dropouts and each part, and leaves room for how it felt', () => {
    const trainer = trainerInfo({ name: 'KICKR', features: { erg: true, simulation: true }, control: true, drops: { count: 1, seconds: 8 } })
    const note = reportNote(trainerReport({ workout, samples: ride(), trainer }), { feel: 'Smooth' })
    expect(note).toContain('Trainer: KICKR (ERG, gradient)')
    expect(note).toContain('Dropouts: 1 (8 s without it)')
    expect(note).toContain('Long steady: 100% in range, settles in 2 s')
    expect(note).toContain('Sprints: settles in 2 s')
    expect(note).toContain('How ERG felt: Smooth')
    expect(reportNote(null)).toBe('')
  })
})
