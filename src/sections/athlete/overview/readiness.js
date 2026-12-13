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

// ── The readiness formula (CIQ-123) ──────────────────────────────────────────────────
// A practical score, not the wearable's: how ready the rider is to train today, given
//   past    what training has done to them: form (TSB) as a share of fitness (CTL), against
//           the fatigue today's phase accepts; how fast fitness has climbed; hard days in a row
//   present this morning: the wearable's recovery against the rider's own usual (a nudge,
//           not the base); the calendar; stress, injury, illness
//   future  where the plan is going: the phase (uploaded plan, else season plan) and how close
//           the next A / B race is set how much fatigue is fine (FATIGUE_FLOOR)
// score = READINESS_START + every part, clamped 0–100, then capped (sick, injured, red recovery).
// Every number below is a named constant so it can be tuned in one place.
export const READINESS_START = 75

// Past. Form as a % of fitness: below the phase's floor costs FORM_POINTS_PER_PCT per % (up to
// FORM_MAX, × RACE_WEEK_WEIGHT within a week of an A race); fresh (form ≥ 0) earns FRESH_POINTS.
// Under MIN_CTL there isn't enough riding to judge form, ramp or streaks.
export const FATIGUE_FLOOR = { base: -15, build: -30, peak: -20, taper: -5, race: 0, recovery: -10, transition: -10, none: -20 }
export const FORM_POINTS_PER_PCT = 1
export const FORM_MAX = 25
export const FRESH_POINTS = 5
export const RACE_WEEK_WEIGHT = 1.5
export const MIN_CTL = 10
// Fitness climbing faster than RAMP_LIMIT CTL a week costs RAMP_POINTS per CTL, up to RAMP_MAX.
export const RAMP_LIMIT = 7
export const RAMP_POINTS = 2
export const RAMP_MAX = 10
// Hard days (a measured ride at IF 0.85+) in a row up to yesterday: 2 → 5, 3 or more → 10.
export const HARD_STREAK_POINTS = [[3, 10], [2, 5]]

// Present. The wearable's recovery against the rider's own average of the last
// BASELINE_DAYS (from MIN_BASELINE_READINGS readings; else a typical WEARABLE_TYPICAL):
// WEARABLE_POINTS per point of difference, between WEARABLE_MIN and WEARABLE_MAX.
export const BASELINE_DAYS = 30
export const MIN_BASELINE_READINGS = 7
export const WEARABLE_TYPICAL = 60
export const WEARABLE_POINTS = 0.5
export const WEARABLE_MIN = -15
export const WEARABLE_MAX = 10
// Calendar: booked hours between wake and bed beyond CALENDAR_FREE_HOURS cost
// CALENDAR_POINTS_PER_HOUR each, up to CALENDAR_MAX.
export const CALENDAR_FREE_HOURS = 4
export const CALENDAR_POINTS_PER_HOUR = 2
export const CALENDAR_MAX = 15
export const STRESS_PENALTY  = { none: 0, mild: 5, moderate: 12, severe: 20 }
export const INJURY_PENALTY  = { none: 0, minor: 10, major: 25 }
export const ILLNESS_PENALTY = { none: 0, mild: 15, sick: 35 }
// The most the score can be: sick (below the neck / fever), a major injury, or a red recovery.
export const READINESS_CAP = { illness: { sick: 30 }, injury: { major: 40 }, recovery: 60 }

// Future. A race this close makes the phase at least this strict (days → phase).
export const RACE_SOON = { 'A Race': [[7, 'race'], [14, 'taper']], 'B Race': [[3, 'taper']] }
export const PHASE_LABEL = { base: 'Base', build: 'Build', peak: 'Peak', taper: 'Taper', race: 'Race week', recovery: 'Recovery', transition: 'Transition', none: 'No plan' }

export const STRESS_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Mild' }, { value: 'moderate', label: 'Moderate' }, { value: 'severe', label: 'Severe' }]
export const INJURY_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'minor', label: 'Minor' }, { value: 'major', label: 'Major' }]
export const ILLNESS_OPTIONS = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Head cold' }, { value: 'sick', label: 'Sick' }]

// An uploaded plan's phase name → a phase (plans name them freely).
const PLAN_PHASE_WORDS = [[/race/i, 'race'], [/taper/i, 'taper'], [/peak|sharpen/i, 'peak'], [/build|threshold|vo2|specific/i, 'build'], [/base|foundation|endurance|prep/i, 'base'], [/recover|rest|transition|off/i, 'recovery']]
const planPhase = name => PLAN_PHASE_WORDS.find(([re]) => re.test(name ?? ''))?.[1] ?? null
const daysFrom = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)

// Where the plan is on `day` → { phase, label, source: 'plan' | 'season' | 'race' | null,
// race: { name, days, priority } | null (the next A or B race), floor (FATIGUE_FLOOR) }.
// trainingPlan: the active plan (plansApi shape) | null; seasonWeeks: seasonPlan().weeks;
// races: the season's races.
export function dayOutlook({ day, trainingPlan = null, seasonWeeks = [], races = [] }) {
  let phase = null, source = null
  if (trainingPlan?.startDate) {
    const week = Math.floor(daysFrom(trainingPlan.startDate, day) / 7) + 1
    const p = week >= 1 && week <= trainingPlan.weeksCount ? (trainingPlan.phases ?? []).find(x => week >= x.startWeek && week <= x.endWeek) : null
    if (planPhase(p?.name)) { phase = planPhase(p.name); source = 'plan' }
  }
  if (!phase) {
    const w = seasonWeeks.find(x => x.start <= day && day <= x.end)
    if (w?.phase) { phase = w.phase; source = 'season' }
  }
  const race = (races ?? [])
    .filter(r => r.date >= day && RACE_SOON[r.priority])
    .map(r => ({ name: r.name, priority: r.priority, days: daysFrom(day, r.date) }))
    .sort((x, y) => x.days - y.days)[0] ?? null
  const soon = race ? RACE_SOON[race.priority].find(([days]) => race.days <= days)?.[1] : null
  if (soon && FATIGUE_FLOOR[soon] > FATIGUE_FLOOR[phase ?? 'none']) { phase = soon; source = 'race' }
  phase ??= 'none'
  return { phase, label: PHASE_LABEL[phase], source, race, floor: FATIGUE_FLOOR[phase] }
}

// The rider's usual recovery: the average of the saved wearable days in the BASELINE_DAYS
// before `day`, from MIN_BASELINE_READINGS of them, else null. recoveries: { date: { recovery } }.
export function usualRecovery(recoveries, day) {
  const start = new Date(`${day}T12:00:00`); start.setDate(start.getDate() - BASELINE_DAYS)
  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
  const vals = Object.entries(recoveries ?? {}).filter(([d, r]) => d >= from && d < day && r?.recovery != null).map(([, r]) => r.recovery)
  return vals.length >= MIN_BASELINE_READINGS ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
}

export const calendarPoints = bookedHours =>
  Math.min(CALENDAR_MAX, Math.max(0, (bookedHours - CALENDAR_FREE_HOURS) * CALENDAR_POINTS_PER_HOUR))

// The past's parts from the training load (loadContext(): ctl, atl, ctlWeekAgo, hardStreak)
// and the outlook. → [part] (empty with too little riding). Every one comes from rides.
export function pastParts(load, outlook) {
  if (!load || load.ctl == null || load.ctl < MIN_CTL) return []
  const parts = []
  const form = Math.round(((load.ctl - load.atl) / load.ctl) * 100)
  const raceWeek = outlook.race?.priority === 'A Race' && outlook.race.days <= 7
  const below = outlook.floor - form
  const formPoints = form >= 0 ? FRESH_POINTS : below > 0 ? -Math.min(FORM_MAX, below * FORM_POINTS_PER_PCT * (raceWeek ? RACE_WEEK_WEIGHT : 1)) : 0
  parts.push({ group: 'past', key: 'form', points: Math.round(formPoints), value: form, floor: outlook.floor })
  if (load.ctlWeekAgo != null) {
    const ramp = Math.round((load.ctl - load.ctlWeekAgo) * 10) / 10
    if (ramp > RAMP_LIMIT) parts.push({ group: 'past', key: 'ramp', points: -Math.round(Math.min(RAMP_MAX, (ramp - RAMP_LIMIT) * RAMP_POINTS)), value: ramp })
  }
  const streak = HARD_STREAK_POINTS.find(([n]) => (load.hardStreak ?? 0) >= n)
  if (streak) parts.push({ group: 'past', key: 'streak', points: -streak[1], value: load.hardStreak })
  return parts
}

// One line for a part, for the score's build and Why?.
export function partText(part, outlook = null) {
  const cap = s => s[0].toUpperCase() + s.slice(1)
  switch (part.key) {
    case 'form': return part.points > 0 ? `Fresh: form +${part.value}% of fitness`
      : part.points < 0 ? `Form ${part.value}% of fitness, more fatigue than ${outlook ? `${outlook.label.toLowerCase()} ` : ''}accepts (${part.floor}%)`
      : `Form ${part.value}% of fitness, within what ${outlook ? `${outlook.label.toLowerCase()} ` : 'the phase '}accepts`
    case 'ramp': return `Fitness up ${part.value} in a week`
    case 'streak': return `${part.value} hard days in a row`
    case 'wearable': return `Recovery ${part.value}, ${part.value >= part.ref ? 'at or above' : 'below'} ${part.usual ? 'your usual' : 'a typical'} ${part.ref}`
    case 'calendar': return `Full calendar, ${part.value} h booked`
    case 'illness': return part.value === 'sick' ? 'Feeling sick' : 'Head cold'
    default: return `${cap(part.value)} ${part.key}` // stress, injury
  }
}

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
// what the rider reported, the wearable's recovery (null when none) and its usual (null),
// the training load (loadContext()) and the outlook (dayOutlook()). The Overview, the
// calendar's Today strip and the journal all use this, so a day is scored the same everywhere.
// → { windows, availHours, freeHours, bookedHours, start, partial (no wearable), parts:
//     [{ group: 'past' | 'present', key, points (signed), value, … }], groups: { past, present },
//     outlook, history (enough riding to judge the past), cap: { key, max } | null,
//     externalScore, readiness, adviceReadiness, rec }
//   externalScore: 100 minus the calendar and what was reported.
export function dayScores({ wake, bed, blocks = [], stress = 'none', injury = 'none', illness = 'none', recovery = null, usual = null, load = null, outlook = null }) {
  const windows = gapsFromBlocks(wake, bed, blocks)
  const availHours = windows[0]?.duration ?? 0
  const freeHours = windows.reduce((s, w) => s + w.duration, 0)
  const bookedHours = Math.max(0, Math.round((toDec(bed) - toDec(wake) - freeHours) * 10) / 10)
  const out = outlook ?? { phase: 'none', label: PHASE_LABEL.none, source: null, race: null, floor: FATIGUE_FLOOR.none }

  const parts = pastParts(load, out)
  const present = (key, points, value, extra = {}) => parts.push({ group: 'present', key, points: Math.round(points), value, ...extra })
  if (recovery != null) {
    const ref = usual ?? WEARABLE_TYPICAL
    present('wearable', Math.max(WEARABLE_MIN, Math.min(WEARABLE_MAX, (recovery - ref) * WEARABLE_POINTS)), recovery, { ref, usual: usual != null })
  }
  const life = [['calendar', calendarPoints(bookedHours), bookedHours], ['stress', STRESS_PENALTY[stress] ?? 0, stress], ['injury', INJURY_PENALTY[injury] ?? 0, injury], ['illness', ILLNESS_PENALTY[illness] ?? 0, illness]]
  for (const [key, points, value] of life) if (Math.round(points) > 0) present(key, -points, value)

  const sum = group => parts.filter(x => x.group === group).reduce((s, x) => s + x.points, 0)
  let readiness = Math.max(0, Math.min(100, READINESS_START + sum('past') + sum('present')))
  const caps = [['illness', READINESS_CAP.illness[illness]], ['injury', READINESS_CAP.injury[injury]], ['recovery', recovery != null && recovery < SCORE_MEDIUM ? READINESS_CAP.recovery : null]]
    .filter(([, max]) => max != null && readiness > max)
  const cap = caps.length ? caps.reduce((x, y) => (y[1] < x[1] ? y : x)) : null
  if (cap) readiness = cap[1]
  const dayOwn = parts.filter(x => ['calendar', 'stress', 'injury', 'illness'].includes(x.key)).reduce((s, x) => s - x.points, 0)
  return {
    windows, availHours, freeHours, bookedHours, start: READINESS_START, partial: recovery == null, parts,
    groups: { past: sum('past'), present: sum('present') }, outlook: out, history: load?.ctl != null && load.ctl >= MIN_CTL,
    cap: cap ? { key: cap[0], max: cap[1] } : null,
    externalScore: Math.max(0, 100 - dayOwn), readiness, adviceReadiness: readiness,
    rec: trainingRec(availHours, readiness),
  }
}

// A saved day + Whoop (internalHealth) + { usual, load, outlook } → { wake, bed, scores },
// with the defaults the Overview uses: wake from Whoop when it has one (a past day keeps the
// wake saved with it), 06:00 / 22:00 only for the timeline math until the rider sets them.
// The Overview and the calendar's Today strip both score today with this.
export function scoreDay(day, whoop, readOnly = false, context = {}) {
  const wake = (readOnly ? day.wake : null) ?? whoop.wakeTime ?? day.wake ?? '06:00'
  const bed = day.bed ?? '22:00'
  const scores = dayScores({ wake, bed, blocks: day.blocks, stress: day.stress, injury: day.injury, illness: day.illness, recovery: whoop.recovery, ...context })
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
    parts: scores.parts.map(({ group, key, points }) => ({ group, key, points })),
    phase: scores.outlook.phase,
    cap: scores.cap?.key ?? null,
    availHours: Math.round(scores.availHours * 100) / 100,
    rec: { kind: scores.rec.kind, label: scores.rec.label },
  }
}

export const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00' }
