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

export const ATHLETE_FTP    = 360

export function zoneColor(v) {
  if (v < 0.56) return '#9CA8A4'   // Z1 — grey
  if (v < 0.76) return '#4A9EE8'   // Z2 — blue
  if (v < 0.88) return '#22C55E'   // Z3 — green
  if (v < 1.06) return '#F5A623'   // Z4 — yellow
  return '#E85555'                  // Z5+ — red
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
