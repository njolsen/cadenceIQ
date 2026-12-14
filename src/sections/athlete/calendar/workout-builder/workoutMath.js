export const INTERVAL_TYPES = [
  { id: 'warmup',           label: 'Warmup',           desc: 'Gradual ramp from easy to target intensity' },
  { id: 'cooldown',         label: 'Cooldown',         desc: 'Progressive ease-down from working pace' },
  { id: 'recovery',         label: 'Recovery',         desc: 'Sustained easy effort — HR low throughout' },
  { id: 'hard',             label: 'Hard',             desc: 'Single sustained hard effort block' },
  { id: 'hard_easy',        label: 'Hard-Easy',        desc: 'Alternating work and rest intervals' },
  { id: 'hard_harder_easy', label: 'Hard-Harder-Easy', desc: 'Escalating blocks — hard, harder, recovery' },
  { id: 'ramp_up',          label: 'Ramp Up',          desc: 'Step-wise intensity increases' },
  { id: 'ramp_down',        label: 'Ramp Down',        desc: 'Step-wise intensity decreases' },
]


// Builder zone groups (tokens.css): Z1 grey, Z2 blue, Z3 green, Z4 yellow, above threshold red.
export const ZONE_LEGEND = [['var(--zone-1)', 'Z1'], ['var(--zone-2)', 'Z2'], ['var(--zone-3)', 'Z3'], ['var(--zone-4)', 'Z4'], ['var(--zone-5)', 'Z5+']]

export function zoneColor(v) {
  if (v < 0.56) return 'var(--zone-1)'
  if (v < 0.76) return 'var(--zone-2)'
  if (v < 0.88) return 'var(--zone-3)'
  if (v < 1.06) return 'var(--zone-4)'
  return 'var(--zone-5)'
}

// A builder block's segments: [{ dur (minutes), v (fraction of FTP) }], from its interval settings.
export function blockShape(b) {
  const s = b.sets ?? 4, st = b.steps ?? 4
  switch (b.type) {
    case 'hard_easy':
      return Array.from({ length: s }, () => [
        { dur: b.workMin ?? 4, v: (b.workFtpPct ?? 95) / 100 },
        { dur: b.restMin ?? 2, v: (b.restFtpPct ?? 55) / 100 },
      ]).flat()
    case 'hard_harder_easy':
      return Array.from({ length: s }, () => [
        { dur: b.hardMin ?? 3,   v: (b.hardFtpPct ?? 85) / 100 },
        { dur: b.harderMin ?? 2, v: (b.harderFtpPct ?? 100) / 100 },
        { dur: b.easyMin ?? 2,   v: (b.easyFtpPct ?? 50) / 100 },
      ]).flat()
    case 'ramp_up': {
      const lo = (b.ftpLow ?? 35) / 100, hi = (b.ftpHigh ?? 88) / 100
      return Array.from({ length: st }, (_, i) => ({
        dur: b.stepMin ?? 5, v: lo + (i / Math.max(st - 1, 1)) * (hi - lo),
      }))
    }
    case 'ramp_down': {
      const hi = (b.ftpHigh ?? 88) / 100, lo = (b.ftpLow ?? 35) / 100
      return Array.from({ length: st }, (_, i) => ({
        dur: b.stepMin ?? 5, v: hi - (i / Math.max(st - 1, 1)) * (hi - lo),
      }))
    }
    default:
      return [{ dur: b.durationMin ?? 15, v: (b.ftpPct ?? 60) / 100 }]
  }
}

// A builder block's total minutes.
export function blockMinutes(b) {
  switch (b.type) {
    case 'hard_easy':        return (b.sets ?? 4) * ((b.workMin ?? 4) + (b.restMin ?? 2))
    case 'hard_harder_easy': return (b.sets ?? 3) * ((b.hardMin ?? 3) + (b.harderMin ?? 2) + (b.easyMin ?? 2))
    case 'ramp_up':
    case 'ramp_down':        return (b.steps ?? 4) * (b.stepMin ?? 5)
    default:                 return b.durationMin ?? 15
  }
}

// Every segment of a workout's blocks, in order.
export const workoutSegments = blocks => (blocks ?? []).flatMap(blockShape)

// Builder zone group for a fraction of FTP (same cut-offs as zoneColor).
export function zoneName(v) {
  if (v < 0.56) return 'Z1'
  if (v < 0.76) return 'Z2'
  if (v < 0.88) return 'Z3'
  if (v < 1.06) return 'Z4'
  return 'Z5+'
}

export function fmtDurShort(min) {
  const totalSec = Math.round(min * 60)
  const m = Math.floor(totalSec / 60), s = totalSec % 60
  return s > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${m}m`
}

export function stepDur(val, dir, minVal = 0.25, maxVal = 30) {
  const step = val < 2 ? 0.25 : val < 5 ? 0.5 : 1
  return dir > 0 ? Math.min(maxVal, val + step) : Math.max(minVal, val - step)
}

export function fmtDurHMS(min) {
  const totalSec = Math.round((min ?? 0) * 60)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function parseDurInput(str, minVal, maxVal) {
  const t = str.trim()
  // H:MM:SS
  const hmsMatch = t.match(/^(\d+):(\d{1,2}):(\d{1,2})$/)
  if (hmsMatch) {
    const h = parseInt(hmsMatch[1]), m = parseInt(hmsMatch[2]), s = parseInt(hmsMatch[3])
    if (m >= 60 || s >= 60) return null
    const res = h * 60 + m + s / 60
    return Math.max(minVal, Math.min(maxVal, res))
  }
  // M:SS
  const msMatch = t.match(/^(\d+):(\d{1,2})$/)
  if (msMatch) {
    const m = parseInt(msMatch[1]), s = parseInt(msMatch[2])
    if (s >= 60) return null
    const res = m + s / 60
    return Math.max(minVal, Math.min(maxVal, res))
  }
  const num = parseFloat(t)
  if (!isNaN(num) && num > 0) return Math.max(minVal, Math.min(maxVal, num))
  return null
}

// Minutes → '1h 30m', '4m 30s', '45s'.
export function fmtMin(min) {
  if (!min) return '0m'
  if (min < 1) return `${Math.round(min * 60)}s`
  const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min % 1) * 60)
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}
