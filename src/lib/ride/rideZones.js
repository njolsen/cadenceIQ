// Where a live number sits in the rider's zones (CIQ-211), for the ride view's zone bars, and the
// time spent in each. Zones are [{ low, high }] in order (power zones from lib/powerZones.js as
// saved on the profile, heart rate zones from lib/hrZones.js); the last one has no top (high null).

// How far past its bottom the open top zone's bar reaches (its bottom × this).
export const OPEN_TOP = 1.3

// The zone index for a value: the last zone whose bottom it reaches; below the first → 0.
// null when there's no value or no zones.
export function zoneIndex(zones, value) {
  if (!zones?.length || !Number.isFinite(value)) return null
  let at = 0
  zones.forEach((z, i) => { if (value >= (Number(z.low) || 0)) at = i })
  return at
}

// Where a value sits on a bar of equal-width zones, 0–1 (the marker's left edge).
export function zoneSpot(zones, value) {
  const i = zoneIndex(zones, value)
  if (i == null) return null
  const z = zones[i]
  const low = Number(z.low) || 0
  const next = zones[i + 1]
  const top = next ? Number(next.low) : Math.max(low + 1, Math.round(low * OPEN_TOP))
  const within = Math.min(1, Math.max(0, (value - low) / Math.max(1, top - low)))
  return (i + within) / zones.length
}

// One more second in the zone of `value` → a new array of seconds per zone (unchanged without one).
export function addZoneSecond(times, zones, value) {
  const i = zoneIndex(zones, value)
  const next = zones?.length ? zones.map((_, k) => times?.[k] ?? 0) : []
  if (i != null) next[i] += 1
  return next
}

// A zone's range in words: '196–235 W', '≥ 316 W', '< 128 bpm'.
export function zoneRange(z, unit) {
  if (z.high == null) return `≥ ${z.low} ${unit}`
  if (!z.low) return `< ${z.high + 1} ${unit}`
  return `${z.low}–${z.high} ${unit}`
}

// '12 min' / '45 s' for time in a zone.
export const zoneMinutes = s => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`)
