// The morning recovery ring under each day of the stage (CIQ-238). The wearable is the source
// of truth: its own score is shown as it is, never recomputed. Display only; nothing here is
// sent anywhere (Oura and Garmin data stay out of AI).

import { SCORE_GOOD, SCORE_MEDIUM } from './readiness'

// What each source's morning score is called.
export const RING_SOURCES = {
  whoop: 'Whoop recovery',
  oura: 'Oura readiness',
  garmin: 'Garmin watch recovery, worked out by CadenceIQ',
  apple: 'Apple Watch recovery, worked out by CadenceIQ',
}
export const CHECK_IN_LABEL = 'from your check-in'

// A score → 'good' | 'medium' | 'bad' (the CIQ-52 bands).
export const ringBand = score => (score >= SCORE_GOOD ? 'good' : score >= SCORE_MEDIUM ? 'medium' : 'bad')

const clean = v => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(0, Math.min(100, Math.round(Number(v)))) : null)

// recoveryRing({ saved, live, checkIn }) → { score, band, source, label, kind: 'wearable' | 'checkin' | 'none' }
// saved: the saved wearable day for the date (recovery_days, one source) | null; live: today's
// live wearable values when the date is today | null; checkIn: the morning check-in's score
// (CIQ-240) | null. The wearable wins; the check-in only fills in without one; else an empty ring.
export function recoveryRing({ saved = null, live = null, checkIn = null } = {}) {
  for (const day of [live, saved]) {
    const score = clean(day?.recovery)
    if (score != null) {
      const source = day.source ?? 'whoop'
      return { score, band: ringBand(score), source, label: RING_SOURCES[source] ?? 'Recovery', kind: 'wearable' }
    }
  }
  const score = clean(checkIn)
  if (score != null) return { score, band: ringBand(score), source: 'checkin', label: CHECK_IN_LABEL, kind: 'checkin' }
  return { score: null, band: null, source: null, label: 'No recovery yet', kind: 'none' }
}

// One ring per date: dates → { date: recoveryRing() }. recoveries: { date: saved day };
// today / live: today's date and its live values; checkIns: { date: score }.
export function weekRings({ dates, recoveries = {}, today = null, live = null, checkIns = {} }) {
  return Object.fromEntries(dates.map(date => [date, recoveryRing({
    saved: recoveries?.[date] ?? null,
    live: date === today ? live : null,
    checkIn: checkIns?.[date] ?? null,
  })]))
}

// The legend's words: the sources the week's rings came from.
export function ringLegend(rings) {
  const labels = [...new Set(Object.values(rings).filter(r => r.kind !== 'none').map(r => r.label))]
  return labels.length ? labels.join(' · ') : null
}
