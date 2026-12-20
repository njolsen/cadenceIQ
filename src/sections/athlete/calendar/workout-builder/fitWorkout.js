// A builder workout as a FIT workout file (CIQ-25), for Garmin Edge and other head units that
// read FIT workouts. Sending it straight to the device needs the official Garmin API (CIQ-27),
// so the rider copies the file onto the device (Garmin/NewFiles over USB).
// Targets are % of FTP (FIT's custom power range 0–1000 = % FTP), so the device uses the FTP
// set on it. Each step gets a band of ±TARGET_BAND % around the builder's level.
// Work / rest repeats (hard_easy, hard_harder_easy) become FIT repeat steps; warmup / cooldown
// are steady steps marked as such; ramps are their steady steps, as in the .zwo export.

import { T, fitFile, fitTime } from '../../../../lib/fit/fitEncode'

export { fitCrc } from '../../../../lib/fit/fitEncode'

export const TARGET_BAND = 5

const DURATION = { time: 0, repeatUntilStepsComplete: 6 }
const TARGET = { power: 4 }
const INTENSITY = { active: 0, rest: 1, warmup: 2, cooldown: 3 }

const ms = min => Math.max(1, Math.round(min * 60)) * 1000
const step = (min, pct, intensity, name) => ({ kind: 'step', ms: ms(min), pct: Math.round(pct), intensity, name })

// Builder blocks → [{ kind: 'step', ms, pct, intensity, name } | { kind: 'repeat', from, times }],
// where a repeat sends the device back to step index `from`, `times` times in all.
export function fitSteps(blocks) {
  const out = []
  for (const b of blocks ?? []) {
    switch (b.type) {
      case 'warmup':
        out.push(step(b.durationMin ?? 15, b.ftpPct ?? 60, INTENSITY.warmup, 'Warm up')); break
      case 'cooldown':
        out.push(step(b.durationMin ?? 15, b.ftpPct ?? 50, INTENSITY.cooldown, 'Cool down')); break
      case 'hard_easy': {
        const from = out.length
        out.push(step(b.workMin ?? 4, b.workFtpPct ?? 95, INTENSITY.active, 'Work'))
        out.push(step(b.restMin ?? 2, b.restFtpPct ?? 55, INTENSITY.rest, 'Recover'))
        if ((b.sets ?? 4) > 1) out.push({ kind: 'repeat', from, times: b.sets ?? 4 })
        break
      }
      case 'hard_harder_easy': {
        const from = out.length
        out.push(step(b.hardMin ?? 3, b.hardFtpPct ?? 85, INTENSITY.active, 'Hard'))
        out.push(step(b.harderMin ?? 2, b.harderFtpPct ?? 100, INTENSITY.active, 'Harder'))
        out.push(step(b.easyMin ?? 2, b.easyFtpPct ?? 50, INTENSITY.rest, 'Easy'))
        if ((b.sets ?? 3) > 1) out.push({ kind: 'repeat', from, times: b.sets ?? 3 })
        break
      }
      case 'ramp_up':
      case 'ramp_down': {
        const st = b.steps ?? 4, lo = b.ftpLow ?? 35, hi = b.ftpHigh ?? 88
        for (let i = 0; i < st; i++) {
          const f = i / Math.max(st - 1, 1)
          out.push(step(b.stepMin ?? 5, b.type === 'ramp_up' ? lo + f * (hi - lo) : hi - f * (hi - lo), INTENSITY.active, 'Ramp'))
        }
        break
      }
      default:
        out.push(step(b.durationMin ?? 15, b.ftpPct ?? 60, INTENSITY.active, 'Steady'))
    }
  }
  return out
}

// Total seconds the device will run: repeats counted.
export function fitSeconds(steps) {
  let total = 0
  steps.forEach((s, i) => {
    if (s.kind === 'step') total += s.ms / 1000
    else total += (s.times - 1) * steps.slice(s.from, i).reduce((sum, x) => sum + (x.kind === 'step' ? x.ms / 1000 : 0), 0)
  })
  return total
}

// { name, blocks } → the .fit file's bytes (Uint8Array). now = the file's creation time.
export function workoutToFit({ name, blocks }, now = new Date()) {
  const title = name?.trim() || 'CadenceIQ workout'
  const steps = fitSteps(blocks)
  const created = fitTime(now.getTime())
  const messages = [
    [0, 0, [[0, T.enum, 5], [1, T.uint16, 255], [2, T.uint16, 0], [3, T.uint32z, created || 1], [4, T.uint32, created]]], // file_id: workout, development
    [1, 26, [[4, T.enum, 2], [6, T.uint16, steps.length], [8, T.string, title]]], // workout: cycling
    ...steps.map((s, i) => (s.kind === 'repeat'
      ? [3, 27, [[254, T.uint16, i], [1, T.enum, DURATION.repeatUntilStepsComplete], [2, T.uint32, s.from], [4, T.uint32, s.times]]]
      : [2, 27, [[254, T.uint16, i], [0, T.string, `${s.name} ${s.pct}%`], [1, T.enum, DURATION.time], [2, T.uint32, s.ms],
          [3, T.enum, TARGET.power], [4, T.uint32, 0], [5, T.uint32, Math.max(1, s.pct - TARGET_BAND)], [6, T.uint32, s.pct + TARGET_BAND],
          [7, T.enum, s.intensity]]])),
  ]
  return fitFile(messages)
}
