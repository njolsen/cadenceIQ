import { describe, it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import FitParser from 'fit-file-parser'
import { workoutToFit, fitSteps, fitSeconds, fitCrc } from './fitWorkout'
import { blockMinutes } from './workoutMath'

const blocks = [
  { type: 'warmup', durationMin: 10, ftpPct: 60 },
  { type: 'hard_easy', sets: 5, workMin: 4, restMin: 2, workFtpPct: 100, restFtpPct: 55 },
  { type: 'ramp_up', steps: 3, stepMin: 2, ftpLow: 60, ftpHigh: 90 },
  { type: 'hard_harder_easy', sets: 2, hardMin: 3, harderMin: 2, easyMin: 2, hardFtpPct: 85, harderFtpPct: 105, easyFtpPct: 50 },
  { type: 'cooldown', durationMin: 10, ftpPct: 50 },
]
const now = new Date('2026-12-11T12:00:00Z')

const parse = bytes => new Promise((resolve, reject) => {
  const Parser = FitParser.default ?? FitParser
  new Parser({ force: false, mode: 'list' }).parse(Buffer.from(bytes), (err, data) => (err ? reject(err) : resolve(data)))
})

// Reads every workout_step message straight from the bytes (the parser keeps only the last).
function readSteps(bytes) {
  const view = new DataView(bytes.buffer)
  const defs = {}
  const steps = []
  let i = bytes[0]
  const end = bytes[0] + view.getUint32(4, true)
  while (i < end) {
    const head = bytes[i++]
    const local = head & 0x0f
    if (head & 0x40) {
      const global = view.getUint16(i + 2, true)
      const n = bytes[i + 4]
      const fields = Array.from({ length: n }, (_, k) => ({ num: bytes[i + 5 + 3 * k], size: bytes[i + 6 + 3 * k] }))
      defs[local] = { global, fields }
      i += 5 + 3 * n
      continue
    }
    const { global, fields } = defs[local]
    const msg = {}
    for (const { num, size } of fields) {
      msg[num] = size === 1 ? bytes[i] : size === 2 ? view.getUint16(i, true) : size === 4 ? view.getUint32(i, true)
        : new TextDecoder().decode(bytes.slice(i, i + size)).replace(/\0.*$/s, '')
      i += size
    }
    if (global === 27) steps.push(msg)
  }
  return steps
}

describe('workoutToFit', () => {
  it('writes a valid FIT workout file (header and file CRC check out)', async () => {
    const bytes = workoutToFit({ name: 'Threshold 5×4', blocks }, now)
    expect(String.fromCharCode(...bytes.slice(8, 12))).toBe('.FIT')
    expect(fitCrc(bytes.slice(0, 12))).toBe(bytes[12] | (bytes[13] << 8))
    expect(fitCrc(bytes)).toBe(0) // the whole file, its CRC included
    const data = await parse(bytes)
    expect(data.file_ids[0]).toMatchObject({ type: 'workout', manufacturer: 'development', time_created: now })
    expect(data.workout).toMatchObject({ sport: 'cycling', wkt_name: 'Threshold 5×4', num_valid_steps: readSteps(bytes).length })
  })

  it('writes each step as % of FTP with a ±5 band, and repeats as repeat steps', () => {
    const steps = readSteps(workoutToFit({ name: 'x', blocks }, now))
    const view = steps.map(s => (s[1] === 6 ? `repeat from ${s[2]} ×${s[4]}` : `${s[0]} ${s[2] / 1000}s ${s[5]}-${s[6]} i${s[7]}`))
    expect(view).toEqual([
      'Warm up 60% 600s 55-65 i2',
      'Work 100% 240s 95-105 i0',
      'Recover 55% 120s 50-60 i1',
      'repeat from 1 ×5',
      'Ramp 60% 120s 55-65 i0',
      'Ramp 75% 120s 70-80 i0',
      'Ramp 90% 120s 85-95 i0',
      'Hard 85% 180s 80-90 i0',
      'Harder 105% 120s 100-110 i0',
      'Easy 50% 120s 45-55 i1',
      'repeat from 7 ×2',
      'Cool down 50% 600s 45-55 i3',
    ])
    expect(steps.map(s => s[254])).toEqual(steps.map((_, k) => k))
  })

  it('lasts as long as the builder says, defaults included', () => {
    const bare = ['warmup', 'steady', 'hard_easy', 'hard_harder_easy', 'ramp_up', 'ramp_down', 'cooldown'].map(type => ({ type }))
    for (const list of [blocks, bare]) {
      const minutes = list.reduce((sum, b) => sum + blockMinutes(b), 0)
      expect(fitSeconds(fitSteps(list))).toBe(minutes * 60)
    }
  })

  it('keeps long names within the field without splitting a character', () => {
    const name = 'Über-long sweet spot session with a very long name ×3'
    const steps = readSteps(workoutToFit({ name, blocks: [{ type: 'steady', durationMin: 30, ftpPct: 90 }] }, now))
    expect(steps).toHaveLength(1)
    return parse(workoutToFit({ name, blocks: [] }, now)).then(d => {
      expect(name.startsWith(d.workout.wkt_name)).toBe(true)
      expect(new TextEncoder().encode(d.workout.wkt_name).length).toBeLessThan(32)
    })
  })
})
