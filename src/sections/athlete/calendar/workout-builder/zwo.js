// A builder workout as a Zwift workout file (.zwo, CIQ-24). Zwift has no public API, so the
// rider downloads the file and puts it in Documents/Zwift/Workouts/<Zwift id>/. Power in a
// .zwo is a fraction of FTP, so Zwift rides it at the rider's own FTP in Zwift.
// Each block is written the way the builder draws it (blockShape): steady blocks as
// SteadyState, warmup / cooldown as Zwift's Warmup / Cooldown at the block's level, work /
// rest repeats as IntervalsT, 3-step repeats and step ramps as their steady steps.

import { blockMinutes } from './workoutMath'

const sec = min => Math.max(1, Math.round(min * 60))
const pw = pct => (Math.round(pct * 10) / 1000).toFixed(3) // 95 (%) → "0.950"
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function blockXml(b) {
  // A block ridden by feel (CIQ-202): Zwift's free ride for its length, no target.
  if (b.feel) return [`<FreeRide Duration="${sec(blockMinutes(b))}"/>`]
  switch (b.type) {
    case 'warmup':
    case 'cooldown': {
      const tag = b.type === 'warmup' ? 'Warmup' : 'Cooldown'
      const p = pw(b.ftpPct ?? (b.type === 'warmup' ? 60 : 50))
      return [`<${tag} Duration="${sec(b.durationMin ?? 15)}" PowerLow="${p}" PowerHigh="${p}"/>`]
    }
    case 'hard_easy':
      return [`<IntervalsT Repeat="${b.sets ?? 4}" OnDuration="${sec(b.workMin ?? 4)}" OffDuration="${sec(b.restMin ?? 2)}" OnPower="${pw(b.workFtpPct ?? 95)}" OffPower="${pw(b.restFtpPct ?? 55)}"/>`]
    case 'hard_harder_easy':
      return Array.from({ length: b.sets ?? 3 }, () => [
        `<SteadyState Duration="${sec(b.hardMin ?? 3)}" Power="${pw(b.hardFtpPct ?? 85)}"/>`,
        `<SteadyState Duration="${sec(b.harderMin ?? 2)}" Power="${pw(b.harderFtpPct ?? 100)}"/>`,
        `<SteadyState Duration="${sec(b.easyMin ?? 2)}" Power="${pw(b.easyFtpPct ?? 50)}"/>`,
      ]).flat()
    case 'ramp_up':
    case 'ramp_down': {
      const st = b.steps ?? 4, lo = b.ftpLow ?? 35, hi = b.ftpHigh ?? 88
      return Array.from({ length: st }, (_, i) => {
        const f = i / Math.max(st - 1, 1)
        const pct = b.type === 'ramp_up' ? lo + f * (hi - lo) : hi - f * (hi - lo)
        return `<SteadyState Duration="${sec(b.stepMin ?? 5)}" Power="${pw(pct)}"/>`
      })
    }
    default:
      return [`<SteadyState Duration="${sec(b.durationMin ?? 15)}" Power="${pw(b.ftpPct ?? 60)}"/>`]
  }
}

// { name, blocks } → the .zwo XML text.
export function workoutToZwo({ name, blocks, description = '' }) {
  const steps = (blocks ?? []).flatMap(blockXml).map(s => `    ${s}`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<workout_file>
  <author>CadenceIQ</author>
  <name>${esc(name?.trim() || 'CadenceIQ workout')}</name>
  <description>${esc(description)}</description>
  <sportType>bike</sportType>
  <tags/>
  <workout>
${steps}
  </workout>
</workout_file>
`
}

// A safe file name: "Threshold 4×8" → "threshold-4x8.zwo".
export function workoutFileName(name, ext) {
  const base = String(name ?? '').normalize('NFKD').replace(/[×x]/g, 'x').replace(/[^\w\s-]/g, '').trim()
    .toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60)
  return `${base || 'workout'}.${ext}`
}
