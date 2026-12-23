import { describe, it, expect } from 'vitest'
import { workoutToZwo, workoutFileName } from './zwo'
import { blockMinutes } from './workoutMath'

const blocks = [
  { id: 1, type: 'warmup', durationMin: 10, ftpPct: 60 },
  { id: 2, type: 'hard_easy', sets: 5, workMin: 4, restMin: 2, workFtpPct: 105, restFtpPct: 55 },
  { id: 3, type: 'hard_harder_easy', sets: 2, hardMin: 3, harderMin: 2, easyMin: 2, hardFtpPct: 85, harderFtpPct: 100, easyFtpPct: 50 },
  { id: 4, type: 'ramp_up', steps: 3, stepMin: 5, ftpLow: 60, ftpHigh: 90 },
  { id: 5, type: 'hard', durationMin: 0.5, ftpPct: 120 },
  { id: 6, type: 'cooldown', durationMin: 10, ftpPct: 50 },
]

// Total seconds a .zwo describes (IntervalsT counts Repeat × (on + off)).
function zwoSeconds(xml) {
  let total = 0
  for (const m of xml.matchAll(/<(\w+) ([^>]*)\/>/g)) {
    const a = Object.fromEntries([...m[2].matchAll(/(\w+)="([^"]*)"/g)].map(x => [x[1], Number(x[2])]))
    total += m[1] === 'IntervalsT' ? a.Repeat * (a.OnDuration + a.OffDuration) : a.Duration
  }
  return total
}

describe('workoutToZwo', () => {
  const xml = workoutToZwo({ name: 'VO2 & "threshold" <mix>', blocks })

  it('is a Zwift workout file with the name escaped', () => {
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<workout_file>/)
    expect(xml).toContain('<name>VO2 &amp; &quot;threshold&quot; &lt;mix&gt;</name>')
    expect(xml).toContain('<sportType>bike</sportType>')
  })

  it('writes a block ridden by feel as a free ride (CIQ-202)', () => {
    const feel = workoutToZwo({ name: 'By feel', blocks: [{ id: 1, type: 'hard_easy', sets: 3, workMin: 4, restMin: 2, feel: true }] })
    expect(feel).toContain('<FreeRide Duration="1080"/>')
    expect(feel).not.toContain('IntervalsT')
  })

  it('writes power as a fraction of FTP', () => {
    expect(xml).toContain('<Warmup Duration="600" PowerLow="0.600" PowerHigh="0.600"/>')
    expect(xml).toContain('<IntervalsT Repeat="5" OnDuration="240" OffDuration="120" OnPower="1.050" OffPower="0.550"/>')
    expect(xml).toContain('<SteadyState Duration="30" Power="1.200"/>')
    expect(xml).toContain('<Cooldown Duration="600" PowerLow="0.500" PowerHigh="0.500"/>')
  })

  it('writes step ramps and 3-step repeats as their steps', () => {
    expect(xml).toContain('<SteadyState Duration="300" Power="0.600"/>\n    <SteadyState Duration="300" Power="0.750"/>\n    <SteadyState Duration="300" Power="0.900"/>')
    expect(xml.match(/Power="1.000"/g)).toHaveLength(2)
  })

  it('lasts exactly as long as the builder workout', () => {
    const minutes = blocks.reduce((s, b) => s + blockMinutes(b), 0)
    expect(zwoSeconds(xml)).toBe(minutes * 60)
    const bare = ['warmup', 'steady', 'hard_easy', 'hard_harder_easy', 'ramp_up', 'ramp_down', 'cooldown'].map(type => ({ type }))
    expect(zwoSeconds(workoutToZwo({ name: 'x', blocks: bare }))).toBe(bare.reduce((s, b) => s + blockMinutes(b), 0) * 60)
  })

  it('has a fallback name', () => {
    expect(workoutToZwo({ name: '  ', blocks: [] })).toContain('<name>CadenceIQ workout</name>')
  })
})

describe('workoutFileName', () => {
  it('makes a safe file name', () => {
    expect(workoutFileName('Threshold 4×8 (hard!)', 'zwo')).toBe('threshold-4x8-hard.zwo')
    expect(workoutFileName('', 'fit')).toBe('workout.fit')
  })
})
