import { gapsFromBlocks, toDec } from './dayTime'

// Today's Whoop readings, or null for anything missing. Never filled with sample values:
// a missing reading stays missing so the screen can say so (CIQ-49).
export function internalHealth(live) {
  return {
    recovery:     live?.recovery ?? null,
    recoveryDate: live?.recoveryDate ?? null,   // date Whoop scored it; may be yesterday early in the day
    hrv:          live?.hrv ?? null,
    hrvTrend:     live?.hrvTrend ?? null,
    sleep:        live?.sleep ?? null,
    sleepTrend:   live?.sleepTrend ?? null,
    rhr:          live?.rhr ?? null,
    rhrTrend:     live?.rhrTrend ?? null,
    wakeTime:     live?.wakeTime ?? null,
  }
}

// With no score at all, recommendations take the moderate branch and say so.
const UNKNOWN_READINESS = 60
export const NO_RECOVERY_NOTE = 'No recovery data, so this assumes moderate readiness.'

// Color bands for every 0–100 score (Whoop recovery, readiness, external load), matching
// Whoop's own: green 67+, yellow 34–66, red 33 and under. These only color a score; the
// training advice below keeps its own cut-offs.
export const SCORE_GOOD = 67
export const SCORE_MEDIUM = 34

// fill: rings, dots and numbers on navy. text: numbers and words on white. bg: a soft tint.
export function scoreColor(score) {
  if (score >= SCORE_GOOD)   return { fill: 'var(--color-good)',   text: 'var(--color-good-text)',   bg: 'rgb(var(--rgb-good) / 0.12)' }
  if (score >= SCORE_MEDIUM) return { fill: 'var(--color-medium)', text: 'var(--color-medium-text)', bg: 'rgb(var(--rgb-medium) / 0.14)' }
  return                            { fill: 'var(--color-bad)',    text: 'var(--color-bad-text)',    bg: 'rgb(var(--rgb-bad) / 0.12)' }
}

export function readinessLabel(score) {
  if (score >= 85) return 'Primed to train'
  if (score >= 75) return 'Good to train'
  if (score >= 60) return 'Train with care'
  if (score >= 45) return 'Take it easy today'
  return 'Rest recommended'
}

// ── The readiness formula (CIQ-122) ──────────────────────────────────────────────────
// Every number the score uses, in one place so it can be tuned. The score is
//   start  = the wearable's recovery (0–100), or NO_WEARABLE_BASE without one (marked partial)
//   − yesterday's load: its TSS against fitness + the hardest ride's IF (halved with a wearable,
//     whose recovery has already seen part of it)
//   − the calendar: booked hours beyond a normal day
//   − what the rider reports: stress, injury, illness
// clamped to 0–100, then capped when sick or badly injured. No log step: it always shows.
export const NO_WEARABLE_BASE = 70
export const WEARABLE_LOAD_WEIGHT = 0.5
export const NO_WEARABLE_NOTE = `No wearable recovery, so the score starts from ${NO_WEARABLE_BASE}.`
// TSS: each fitness-day (CTL) of load beyond one costs TSS_POINTS, up to TSS_MAX. Without a
// fitness figure (CTL under 10), TSS_REF stands in for it.
export const TSS_REF = 50
export const TSS_POINTS = 10
export const TSS_MAX = 20
// IF of yesterday's hardest measured ride → points, hardest band first.
export const INTENSITY_POINTS = [[1.0, 10], [0.9, 7], [0.85, 4]]
// Calendar: booked hours between wake and bed beyond CALENDAR_FREE_HOURS cost
// CALENDAR_POINTS_PER_HOUR each, up to CALENDAR_MAX.
export const CALENDAR_FREE_HOURS = 4
export const CALENDAR_POINTS_PER_HOUR = 2
export const CALENDAR_MAX = 15
export const STRESS_PENALTY  = { none: 0, mild: 5, moderate: 12, severe: 20 }
export const INJURY_PENALTY  = { none: 0, minor: 10, major: 25 }
export const ILLNESS_PENALTY = { none: 0, mild: 15, sick: 35 }
// The most the score can be when sick (below the neck / fever) or with a major injury.
export const READINESS_CAP = { illness: { sick: 30 }, injury: { major: 40 } }

export const STRESS_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Mild' }, { value: 'moderate', label: 'Moderate' }, { value: 'severe', label: 'Severe' }]
export const INJURY_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'minor', label: 'Minor' }, { value: 'major', label: 'Major' }]
export const ILLNESS_OPTIONS = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Head cold' }, { value: 'sick', label: 'Sick' }]

// Yesterday's load from recap()'s rides ({ tss, intensityFactor }) and fitness going into
// today (CTL, or null) → { tss, intensity, ctl } | null (no rides).
export function yesterdayLoad(rides = [], ctl = null) {
  if (!rides.length) return null
  const tss = Math.round(rides.reduce((s, r) => s + (r.tss || 0), 0))
  const ifs = rides.map(r => r.intensityFactor).filter(v => v != null)
  return { tss, intensity: ifs.length ? Math.max(...ifs) : null, ctl: ctl ?? null }
}

// Points yesterday's load takes off, before the wearable weighting.
export function loadPoints(yesterday) {
  if (!yesterday) return { tss: 0, intensity: 0 }
  const ref = yesterday.ctl != null && yesterday.ctl >= 10 ? yesterday.ctl : TSS_REF
  const tss = Math.min(TSS_MAX, Math.max(0, ((yesterday.tss - ref) / ref) * TSS_POINTS))
  const band = yesterday.intensity != null ? INTENSITY_POINTS.find(([min]) => yesterday.intensity >= min) : null
  return { tss, intensity: band ? band[1] : 0 }
}

export const calendarPoints = bookedHours =>
  Math.min(CALENDAR_MAX, Math.max(0, (bookedHours - CALENDAR_FREE_HOURS) * CALENDAR_POINTS_PER_HOUR))

// Training recommendation based on best available window + readiness (null = unknown).
// kind: 'rest' | 'easy' | 'endurance' | 'hard' | 'long', what the journal compares rides with.
export function trainingRec(availHours, readiness) {
  if (readiness == null) {
    const r = recForReadiness(availHours, UNKNOWN_READINESS)
    return { ...r, desc: `${r.desc} ${NO_RECOVERY_NOTE}` }
  }
  return recForReadiness(availHours, readiness)
}

function recForReadiness(availHours, readiness) {
  if (readiness < 45) return { kind: 'rest', label: 'Rest day', desc: 'Readiness is low — even a short ride may compound fatigue. Prioritise sleep and recovery today.', color: 'var(--color-bad)' }
  if (availHours < 0.75) return { kind: 'rest', label: 'No time today', desc: 'Largest gap is under 45 min. Log it as a rest day — a rushed session adds stress without adaptation.', color: 'var(--color-text-muted)' }
  if (availHours < 1.25) return { kind: 'easy', label: 'Easy spin · 45–60 min', desc: 'Short window. A Z1–Z2 spin keeps the legs moving without digging into fatigue.', color: 'var(--zone-1)' }
  if (availHours < 2) {
    if (readiness >= 75) return { kind: 'hard', label: 'Intervals · 60–90 min', desc: 'Solid readiness + tight window. A structured interval session delivers quality over duration.', color: 'var(--zone-5)' }
    return { kind: 'endurance', label: 'Endurance · 60–90 min', desc: 'Moderate readiness. Keep it Z2 — steady aerobic work fits your current recovery state.', color: 'var(--zone-2)' }
  }
  if (availHours < 3) {
    if (readiness >= 75) return { kind: 'hard', label: 'Threshold / tempo · 90–120 min', desc: 'Good readiness + 2h gap. Sweet spot or threshold work — your best adaptation window today.', color: 'var(--zone-4)' }
    return { kind: 'endurance', label: 'Endurance · 2h', desc: 'Moderate readiness. Long Z2 — don\'t force intensity on a tired system.', color: 'var(--zone-2)' }
  }
  if (readiness >= 75) return { kind: 'long', label: 'Long ride · 3h+', desc: '3h+ gap and high readiness. Build the aerobic base that race fitness is built on.', color: 'var(--zone-2)' }
  return { kind: 'endurance', label: 'Endurance · 2–3h', desc: 'Long window but moderate readiness. Cap at 2.5h in Z2 — volume without intensity suits your current state.', color: 'var(--zone-2)' }
}

// One day's scores from its inputs: the saved day (wake/bed already resolved to clock times),
// what the rider reported, the wearable's recovery (null when none) and yesterday's load
// (yesterdayLoad(), null when no ride). The Overview, the calendar's Today strip and the
// journal all use this, so a day is scored the same everywhere.
// → { windows, availHours, freeHours, bookedHours, base, partial, deductions: [{ key, label,
//     points, detail }], cap: { key, max } | null, externalScore, readiness, adviceReadiness, rec }
//   externalScore: 100 minus the day's own deductions (calendar, stress, injury, illness).
export function dayScores({ wake, bed, blocks = [], stress = 'none', injury = 'none', illness = 'none', recovery = null, yesterday = null }) {
  const windows = gapsFromBlocks(wake, bed, blocks)
  const availHours = windows[0]?.duration ?? 0
  const freeHours = windows.reduce((s, w) => s + w.duration, 0)
  const bookedHours = Math.max(0, Math.round((toDec(bed) - toDec(wake) - freeHours) * 10) / 10)
  const hasRecovery = recovery != null
  const base = hasRecovery ? recovery : NO_WEARABLE_BASE

  const weight = hasRecovery ? WEARABLE_LOAD_WEIGHT : 1
  const load = loadPoints(yesterday)
  const deductions = []
  const add = (key, label, points, detail) => { const p = Math.round(points); if (p > 0) deductions.push({ key, label, points: p, detail }) }
  if (yesterday) {
    const detail = [`${yesterday.tss} TSS`, yesterday.intensity != null ? `IF ${yesterday.intensity.toFixed(2)}` : null].filter(Boolean).join(' · ')
    add('yesterday', 'Yesterday', (load.tss + load.intensity) * weight, detail)
  }
  add('calendar', 'Calendar', calendarPoints(bookedHours), `${bookedHours} h booked`)
  add('stress', 'Stress', STRESS_PENALTY[stress] ?? 0, stress)
  add('injury', 'Injury', INJURY_PENALTY[injury] ?? 0, injury)
  add('illness', 'Illness', ILLNESS_PENALTY[illness] ?? 0, illness)

  const dayOwn = deductions.filter(d => d.key !== 'yesterday').reduce((s, d) => s + d.points, 0)
  const total = deductions.reduce((s, d) => s + d.points, 0)
  let readiness = Math.max(0, Math.min(100, Math.round(base - total)))
  const caps = [['illness', READINESS_CAP.illness[illness]], ['injury', READINESS_CAP.injury[injury]]].filter(([, max]) => max != null && readiness > max)
  const cap = caps.length ? caps.reduce((a, b) => (b[1] < a[1] ? b : a)) : null
  if (cap) readiness = cap[1]
  const rec = trainingRec(availHours, readiness)
  return {
    windows, availHours, freeHours, bookedHours, base, partial: !hasRecovery, deductions,
    cap: cap ? { key: cap[0], max: cap[1] } : null,
    externalScore: Math.max(0, 100 - dayOwn), readiness, adviceReadiness: readiness,
    rec: hasRecovery ? rec : { ...rec, desc: `${rec.desc} ${NO_WEARABLE_NOTE}` },
  }
}

// A saved day + Whoop (internalHealth) + yesterdayLoad() → { wake, bed, scores }, with the defaults the Overview
// uses: wake from Whoop when it has one (a past day keeps the wake saved with it), 06:00 /
// 22:00 only for the timeline math until the rider sets them. The Overview and the calendar's
// Today strip both score today with this, so they give the same advice.
export function scoreDay(day, whoop, readOnly = false, yesterday = null) {
  const wake = (readOnly ? day.wake : null) ?? whoop.wakeTime ?? day.wake ?? '06:00'
  const bed = day.bed ?? '22:00'
  const scores = dayScores({ wake, bed, blocks: day.blocks, stress: day.stress, injury: day.injury, illness: day.illness, recovery: whoop.recovery, yesterday })
  return { wake, bed, scores }
}

// What the Overview showed for the day, saved with it (schedule_days.readiness) so the journal
// keeps the score and advice as given even if the formula changes later.
export function readinessSnapshot(scores, recovery) {
  return {
    score: scores.readiness,
    partial: scores.partial,
    recovery: recovery ?? null,
    external: scores.externalScore,
    deductions: scores.deductions.map(({ key, points }) => ({ key, points })),
    availHours: Math.round(scores.availHours * 100) / 100,
    rec: { kind: scores.rec.kind, label: scores.rec.label },
  }
}

export const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00' }
