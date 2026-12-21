// Analytics → Health from saved recovery days (CIQ-131). Pure.
//
// The wearable is the one source of truth for health (owner's rule), so a date shows one
// source's day, never a mix: the first in HEALTH_SOURCES that saved that date.
// A day: { date, source, recovery, hrv, rhr, sleep, strain, calories } (nulls where unknown).

export const HEALTH_SOURCES = ['whoop', 'oura', 'apple', 'garmin', 'manual']
export const SOURCE_NAMES = { whoop: 'Whoop', oura: 'Oura', apple: 'Apple Watch', garmin: 'Garmin', manual: 'entered by hand' }

const rank = (s, preferred) => {
  if (preferred && s === preferred) return -1
  const i = HEALTH_SOURCES.indexOf(s)
  return i < 0 ? HEALTH_SOURCES.length : i
}

// Saved days from any source → one per date, oldest first. preferred: the wearable the rider
// picked to count for health (profiles.health_source, CIQ-166), ahead of the usual order.
export function healthDays(days, preferred = null) {
  const byDate = new Map()
  for (const d of days ?? []) {
    if (!d?.date) continue
    const have = byDate.get(d.date)
    if (!have || rank(d.source, preferred) < rank(have.source, preferred)) byDate.set(d.date, d)
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

const avg = (xs, digits = 0) => {
  const v = xs.filter(x => x != null && Number.isFinite(Number(x))).map(Number)
  if (!v.length) return null
  const m = v.reduce((a, b) => a + b, 0) / v.length
  return digits ? +m.toFixed(digits) : Math.round(m)
}

// The days from `since` on, and the tiles: the latest recovery and sleep (with their dates),
// average HRV and strain, and the sources the days came from.
export function healthSummary(days, since) {
  const inRange = (days ?? []).filter(d => d.date >= since)
  const last = key => [...inRange].reverse().find(d => d[key] != null) ?? null
  return {
    days: inRange,
    latestRecovery: last('recovery'),
    latestSleep: last('sleep'),
    avgHrv: avg(inRange.map(d => d.hrv)),
    avgStrain: avg(inRange.map(d => d.strain), 1),
    sources: [...new Set(inRange.map(d => d.source))].sort((a, b) => rank(a) - rank(b)),
  }
}

export const sourcesText = sources => sources.length
  ? `From ${sources.map(s => SOURCE_NAMES[s] ?? s).join(' and ')}`
  : null
