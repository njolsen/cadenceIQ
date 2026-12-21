// Race results (CIQ-55): where a rider finished, out of how many, their time and a note,
// kept on their own race (races.result_*). Entered on My profile in Social; seen only by them.

const NOTE_MAX = 300

const wholeNumber = v => {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}

// '1:52:07', '52:07', '3127' (seconds) → seconds; anything else → null
export function parseRaceTime(text) {
  const t = String(text ?? '').trim()
  if (!t) return null
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null
  const parts = t.split(':').map(Number)
  if (parts.slice(1).some(p => p > 59)) return null
  return parts.reduce((total, p) => total * 60 + p, 0)
}

// seconds → '1:52:07' / '52:07'
export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return ''
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

// → { place, field, timeS, note } with only valid values, or null when there's nothing.
// A place beyond the field drops the field (the place is what the rider typed most surely).
export function cleanResult(result) {
  if (!result) return null
  const place = wholeNumber(result.place)
  let field = wholeNumber(result.field)
  if (place && field && place > field) field = null
  const timeS = Number.isInteger(result.timeS) && result.timeS >= 0 ? result.timeS : null
  const note = String(result.note ?? '').trim().slice(0, NOTE_MAX) || null
  if (place == null && field == null && timeS == null && note == null) return null
  return { place, field, timeS, note }
}

export function ordinal(n) {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'}`
}

// '3rd of 42 · 1:52:07' (what is known of it), '' when nothing is.
export function resultText(result) {
  const r = cleanResult(result)
  if (!r) return ''
  const bits = []
  if (r.place) bits.push(r.field ? `${ordinal(r.place)} of ${r.field}` : ordinal(r.place))
  else if (r.field) bits.push(`Field of ${r.field}`)
  if (r.timeS != null) bits.push(formatRaceTime(r.timeS))
  return bits.join(' · ')
}

// Top 10% (or top 3) of the field counts as a podium-ish 'good' result for the tint.
export function resultTone(result) {
  const r = cleanResult(result)
  if (!r?.place) return 'none'
  if (r.place <= 3) return 'podium'
  if (r.field && r.place <= Math.ceil(r.field * 0.1)) return 'top'
  return 'none'
}

// The rider's races split for My profile: past races (newest first, with or without a
// result) and upcoming ones (soonest first). `today` is 'YYYY-MM-DD'.
export function splitRaces(races, today) {
  const list = Array.isArray(races) ? races : []
  const past = list.filter(r => r.date < today).sort((a, b) => b.date.localeCompare(a.date))
  const upcoming = list.filter(r => r.date >= today).sort((a, b) => a.date.localeCompare(b.date))
  return { past, upcoming }
}
