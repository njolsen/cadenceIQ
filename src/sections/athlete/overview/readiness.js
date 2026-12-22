import { gapsFromBlocks, toDec } from './dayTime'
import { ESTIMATED_BY } from '../../../lib/recoveryEstimate'

// Today's Whoop readings, or null for anything missing. Never filled with sample values:
// a missing reading stays missing so the screen can say so (CIQ-49).
export function internalHealth(live) {
  return {
    recovery:     live?.recovery ?? null,
    recoveryDate: live?.recoveryDate ?? null,   // date Whoop scored it; may be yesterday early in the day
    recoveryEstimated: Boolean(live?.recoveryEstimated),   // worked out by CadenceIQ (CIQ-169), not the wearable's own
    hrv:          live?.hrv ?? null,
    hrvTrend:     live?.hrvTrend ?? null,
    sleep:        live?.sleep ?? null,
    sleepTrend:   live?.sleepTrend ?? null,
    rhr:          live?.rhr ?? null,
    rhrTrend:     live?.rhrTrend ?? null,
    wakeTime:     live?.wakeTime ?? null,
    source:       live?.source ?? null,   // the wearable's: Oura's never goes to the AI coach (CIQ-170)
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

// ── The readiness formula (CIQ-124) ──────────────────────────────────────────────────
// Readiness is a weighted average of four sub-scores, each 0–100, where 70 is an ordinary day:
//   Fresh     yesterday's load against fitness: 100 − 30 × (yesterday's TSS ÷ CTL), 10–100.
//             CTL is your average daily TSS, so a rest day scores 100, a usual day 70.
//   Form      form (TSB) as a % of fitness (CTL) against the line today's phase accepts
//             (FORM_LINE): 100 when fresh (≥ 0%), 60 at the line, straight in between;
//             below the line it drops 3 per %.
//   Recovery  the wearable's recovery against your own usual: 75 + (today − your 30-day
//             average), 0–100 (a typical 60 until 7 readings are saved).
//   Life      100 − calendar − stress − injury − illness.
// Readiness = Σ (weight × score) ÷ Σ weight, over the parts that are known (WEIGHTS), then
// capped: sick 30, very sick 15, minor injury 60 (CIQ-188), a major injury (can't train, CIQ-189) 15, red recovery 60,
// and 75 with no rides or wearable at all. The most severe stress, illness or injury also asks a few
// questions and estimates the time off (timeOff.js, CIQ-181).
// The future (CIQ-123) sets the form line: the phase from the training plan or season plan,
// made stricter by an A race within 7 / 14 days or a B race within 3 (dayOutlook()).
// Every number below is a named constant (the formula was on screen until CIQ-234 took the score off the Overview).
export const WEIGHTS = { fresh: 0.25, form: 0.25, recovery: 0.3, life: 0.2 }
export const ORDINARY_DAY = 70

export const FRESH_PER_DAY = 30   // points per day's worth of fitness (TSS ÷ CTL) ridden yesterday
export const FRESH_MIN = 10
export const MIN_CTL = 10         // under this there isn't enough riding to judge fresh or form

// The form line per phase: form as a % of fitness that still scores 60. The zones follow
// the usual form bands (fresh above 0%, productive training to about −30%, high risk below).
export const FORM_LINE = { base: -25, build: -30, peak: -20, taper: -10, race: -5, recovery: -15, transition: -15, none: -30 }
export const FORM_AT_LINE = 60
export const FORM_BELOW = 3

export const BASELINE_DAYS = 30
export const MIN_BASELINE_READINGS = 7
export const WEARABLE_TYPICAL = 60
export const RECOVERY_AT_USUAL = 75

// Life: points off a 100 for the day. Calendar: booked hours between wake and bed beyond
// CALENDAR_FREE_HOURS cost CALENDAR_POINTS_PER_HOUR each, up to CALENDAR_MAX.
export const CALENDAR_FREE_HOURS = 4
export const CALENDAR_POINTS_PER_HOUR = 5
export const CALENDAR_MAX = 40
export const STRESS_PENALTY  = { none: 0, mild: 20, moderate: 45, severe: 70 }
// Injury has one top level since CIQ-189: Major (can't train), saved as 'severe'; days saved with
// the old 'major' read as it (injuryLevel()).
export const INJURY_PENALTY  = { none: 0, minor: 40, severe: 100 }
export const injuryLevel = v => (v === 'major' ? 'severe' : v ?? 'none')
export const ILLNESS_PENALTY = { none: 0, mild: 50, sick: 100, severe: 100 }
// The most the score can be: sick (below the neck) or very sick (fever, flu), a major injury (can't
// train), any injury at all (CIQ-188: never 'Good to train' while hurt), a red recovery,
// or nothing but the day itself to go on.
export const READINESS_CAP = { illness: { sick: 30, severe: 15 }, injury: { minor: 60, severe: 15 }, recovery: 60, noData: 75 }

// What the body allows today (CIQ-188), on top of the score: an injury, an illness or the
// wearable's own recovery limits today's choices to a step (0 rest, 1 easy spin, 2 endurance)
// and a length in minutes. Two or more together are stricter: the shortest length × COMBINED_SHARE.
export const BODY_LIMIT = {
  injury:  { minor: { max: 2, minutes: 120 }, severe: { max: 0 } },
  illness: { mild: { max: 1, minutes: 60 }, sick: { max: 0 }, severe: { max: 0 } },
  recovery: { red: { max: 1, minutes: 60 }, yellow: { max: 4, minutes: 150 } }, // red < SCORE_MEDIUM, yellow < SCORE_GOOD
}
export const COMBINED_SHARE = 0.75
export const BODY_MIN_MINUTES = 30

// Future. A race this close makes the phase at least this strict (days → phase).
export const RACE_SOON = { 'A Race': [[7, 'race'], [14, 'taper']], 'B Race': [[3, 'taper']] }
export const PHASE_LABEL = { base: 'Base', build: 'Build', peak: 'Peak', taper: 'Taper', race: 'Race week', recovery: 'Recovery', transition: 'Transition', none: 'No plan' }

export const STRESS_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Mild' }, { value: 'moderate', label: 'Moderate' }, { value: 'severe', label: 'Severe' }]
export const INJURY_OPTIONS  = [{ value: 'none', label: 'None' }, { value: 'minor', label: 'Minor' }, { value: 'severe', label: 'Major (can\'t train)' }]
export const ILLNESS_OPTIONS = [{ value: 'none', label: 'None' }, { value: 'mild', label: 'Head cold' }, { value: 'sick', label: 'Sick' }, { value: 'severe', label: 'Very sick' }]

// An uploaded plan's phase name → a phase (plans name them freely).
const PLAN_PHASE_WORDS = [[/race/i, 'race'], [/taper/i, 'taper'], [/peak|sharpen/i, 'peak'], [/build|threshold|vo2|specific/i, 'build'], [/base|foundation|endurance|prep/i, 'base'], [/recover|rest|transition|off/i, 'recovery']]
const planPhase = name => PLAN_PHASE_WORDS.find(([re]) => re.test(name ?? ''))?.[1] ?? null
const daysFrom = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)

// Where the plan is on `day` → { phase, label, source: 'plan' | 'season' | 'race' | null,
// race: { name, days, priority } | null (the next A or B race), line (FORM_LINE) }.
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
  if (soon && FORM_LINE[soon] > FORM_LINE[phase ?? 'none']) { phase = soon; source = 'race' }
  phase ??= 'none'
  return { phase, label: PHASE_LABEL[phase], source, race, line: FORM_LINE[phase] }
}

// The rider's usual recovery: the average of the saved wearable days in the BASELINE_DAYS
// before `day`, from MIN_BASELINE_READINGS of them, else null. recoveries: { date: { recovery } }.
export function usualRecovery(recoveries, day) {
  const start = new Date(`${day}T12:00:00`); start.setDate(start.getDate() - BASELINE_DAYS)
  const from = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
  const vals = Object.entries(recoveries ?? {}).filter(([d, r]) => d >= from && d < day && r?.recovery != null).map(([, r]) => r.recovery)
  return vals.length >= MIN_BASELINE_READINGS ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null
}

// Life points the calendar costs for the day's booked hours.
export const calendarPoints = bookedHours =>
  Math.min(CALENDAR_MAX, Math.max(0, (bookedHours - CALENDAR_FREE_HOURS) * CALENDAR_POINTS_PER_HOUR))

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const round1 = x => Math.round(x * 10) / 10
const minus = n => (n < 0 ? `−${-n}` : `${n}`)

// Each sub-score, 0–100 (see the formula above).
export const freshScore = (tss, ctl) => Math.round(clamp(100 - FRESH_PER_DAY * (tss / ctl), FRESH_MIN, 100))
export function formScore(form, line) {
  if (form >= 0) return 100
  if (form >= line) return Math.round(100 - ((100 - FORM_AT_LINE) * form) / line)
  return Math.round(Math.max(0, FORM_AT_LINE - FORM_BELOW * (line - form)))
}
export const recoveryScore = (recovery, ref) => Math.round(clamp(RECOVERY_AT_USUAL + recovery - ref, 0, 100))

// The past's sub-scores from the training load (loadContext(): ctl, atl, yesterdayTss) and
// the outlook → [part] (empty with too little riding). Both come from rides.
export function pastParts(load, outlook) {
  if (!load || load.ctl == null || load.ctl < MIN_CTL) return []
  const tss = Math.round(load.yesterdayTss ?? 0)
  const form = Math.round(((load.ctl - load.atl) / load.ctl) * 100)
  return [
    { group: 'past', key: 'fresh', score: freshScore(tss, load.ctl), value: tss, ctl: Math.round(load.ctl) },
    { group: 'past', key: 'form', score: formScore(form, outlook.line), value: form, line: outlook.line },
  ]
}

const LIFE_TEXT = {
  calendar: v => `Full calendar, ${v} h booked`,
  stress: v => `${v[0].toUpperCase()}${v.slice(1)} stress`,
  injury: v => (injuryLevel(v) === 'severe' ? 'Major injury, can\'t train' : `${v[0].toUpperCase()}${v.slice(1)} injury`),
  illness: v => ({ sick: 'Feeling sick', severe: 'Very sick' }[v] ?? 'Head cold'),
}
export const lifeText = item => LIFE_TEXT[item.key](item.value)

// One line for a part, for the score's build and Why?.
export function partText(part, outlook = null) {
  switch (part.key) {
    case 'fresh': return part.value ? `Yesterday ${part.value} TSS, ${round1(part.value / part.ctl)}× a usual day` : 'Rest yesterday'
    case 'form': {
      const line = `the ${outlook && outlook.phase !== 'none' ? `${outlook.label.toLowerCase()} ` : ''}line of ${minus(part.line)}%`
      return part.value >= 0 ? `Fresh: form +${part.value}% of fitness` : `Form ${minus(part.value)}% of fitness, ${part.value >= part.line ? 'within' : 'past'} ${line}`
    }
    case 'recovery': return `Recovery ${part.value}${part.estimated ? ` (${ESTIMATED_BY})` : ''} vs ${part.usual ? 'your usual' : 'a typical'} ${part.ref}`
    case 'life': return part.items.length ? part.items.map(lifeText).join(', ') : 'Nothing taken off for the day'
    default: return lifeText(part)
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
// → { windows, availHours, freeHours, bookedHours, partial (no wearable), history (enough
//     riding to judge), parts: [{ group: 'past' | 'present', key, score, weight (its share of
//     the known parts), points (score × share), value, … }], outlook, cap: { key, max } | null,
//     externalScore (the life score), readiness, adviceReadiness, rec }
export function dayScores({ wake, bed, blocks = [], stress = 'none', injury: injuryIn = 'none', illness = 'none', recovery = null, recoveryEstimated = false, usual = null, load = null, outlook = null }) {
  const injury = injuryLevel(injuryIn)
  const windows = gapsFromBlocks(wake, bed, blocks)
  const availHours = windows[0]?.duration ?? 0
  const freeHours = windows.reduce((s, w) => s + w.duration, 0)
  const bookedHours = Math.max(0, Math.round((toDec(bed) - toDec(wake) - freeHours) * 10) / 10)
  const out = outlook ?? { phase: 'none', label: PHASE_LABEL.none, source: null, race: null, line: FORM_LINE.none }

  const items = [['calendar', calendarPoints(bookedHours), bookedHours], ['stress', STRESS_PENALTY[stress] ?? 0, stress], ['injury', INJURY_PENALTY[injury] ?? 0, injury], ['illness', ILLNESS_PENALTY[illness] ?? 0, illness]]
    .filter(([, points]) => Math.round(points) > 0).map(([key, points, value]) => ({ key, points: -Math.round(points), value }))
  const life = { group: 'present', key: 'life', score: Math.max(0, 100 + items.reduce((s, i) => s + i.points, 0)), items }
  const parts = [...pastParts(load, out)]
  if (recovery != null) {
    const ref = usual ?? WEARABLE_TYPICAL
    parts.push({ group: 'present', key: 'recovery', score: recoveryScore(recovery, ref), value: recovery, ref, usual: usual != null, estimated: recoveryEstimated })
  }
  parts.push(life)

  // The weighted average over the parts that are known: missing ones drop out and the rest
  // keep their proportions.
  const total = parts.reduce((s, p) => s + WEIGHTS[p.key], 0)
  for (const p of parts) {
    p.weight = WEIGHTS[p.key] / total
    p.points = round1(p.score * p.weight)
  }
  let readiness = Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0))
  const history = parts.some(p => p.group === 'past')
  const caps = [
    ['illness', READINESS_CAP.illness[illness]], ['injury', READINESS_CAP.injury[injury]],
    ['recovery', recovery != null && recovery < SCORE_MEDIUM ? READINESS_CAP.recovery : null],
    ['noData', !history && recovery == null ? READINESS_CAP.noData : null],
  ].filter(([, max]) => max != null && readiness > max)
  const cap = caps.length ? caps.reduce((x, y) => (y[1] < x[1] ? y : x)) : null
  if (cap) readiness = cap[1]
  return {
    windows, availHours, freeHours, bookedHours, partial: recovery == null, history, parts, outlook: out,
    cap: cap ? { key: cap[0], max: cap[1], ...(cap[0] === 'illness' ? { level: illness } : cap[0] === 'injury' ? { level: injury } : {}) } : null,
    externalScore: life.score, readiness, adviceReadiness: readiness,
    rec: trainingRec(availHours, readiness),
    body: { injury, illness, recovery },
  }
}

const STEP_WORDS = [null, 'easy riding', 'easy or endurance riding']
const INJURY_WORDS = { minor: 'A minor injury', severe: 'A major injury' }
const ILLNESS_WORDS = { mild: 'A head cold', sick: 'Feeling sick', severe: 'Very sick' }

// body: dayScores().body → { max step, minutes | null, why, reasons } | null when nothing limits the day.
export function bodyLimit(body) {
  if (!body) return null
  const { injury: injuryIn = 'none', illness = 'none', recovery = null } = body
  const injury = injuryLevel(injuryIn)
  const found = []
  if (BODY_LIMIT.injury[injury]) found.push({ ...BODY_LIMIT.injury[injury], words: INJURY_WORDS[injury] })
  if (BODY_LIMIT.illness[illness]) found.push({ ...BODY_LIMIT.illness[illness], words: ILLNESS_WORDS[illness] })
  if (recovery != null && recovery < SCORE_GOOD) {
    const band = recovery < SCORE_MEDIUM ? 'red' : 'yellow'
    found.push({ ...BODY_LIMIT.recovery[band], words: `a ${Math.round(recovery)} recovery` })
  }
  if (!found.length) return null
  const max = Math.min(...found.map(f => f.max))
  const lengths = found.map(f => f.minutes).filter(m => m != null)
  let minutes = lengths.length ? Math.min(...lengths) : null
  if (minutes != null && found.length > 1) minutes = Math.max(BODY_MIN_MINUTES, Math.floor(minutes * COMBINED_SHARE / 15) * 15)
  if (max === 0) minutes = null
  const words = found.map(f => f.words)
  const cause = words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words.at(-1)}` : words[0]
  const said = cause[0].toUpperCase() + cause.slice(1)
  const allows = max === 0 ? 'no training today' : max >= 3 ? `up to ${minutes} min` : `up to ${minutes} min of ${STEP_WORDS[max]}`
  return { max, minutes, why: `${said}: ${allows}.`, reasons: words }
}

// A saved day + Whoop (internalHealth) + { usual, load, outlook } → { wake, bed, scores },
// with the defaults the Overview uses: wake from Whoop when it has one (a past day keeps the
// wake saved with it), 06:00 / 22:00 only for the timeline math until the rider sets them.
// The Overview and the calendar's Today strip both score today with this.
export function scoreDay(day, whoop, readOnly = false, context = {}) {
  const wake = (readOnly ? day.wake : null) ?? whoop.wakeTime ?? day.wake ?? '06:00'
  const bed = day.bed ?? '22:00'
  const scores = dayScores({ wake, bed, blocks: day.blocks, stress: day.stress, injury: day.injury, illness: day.illness, recovery: whoop.recovery, recoveryEstimated: whoop.recoveryEstimated, ...context })
  return { wake, bed, scores }
}

// What the Overview showed for the day, saved with it (schedule_days.readiness) so the journal
// keeps the score and advice as given even if the formula changes later.
export function readinessSnapshot(scores, recovery) {
  return {
    score: scores.readiness,
    partial: scores.partial,
    recovery: recovery ?? null,
    ...(scores.parts.some(p => p.estimated) ? { recoveryEstimated: true } : {}),
    external: scores.externalScore,
    parts: scores.parts.map(({ group, key, score, weight }) => ({ group, key, score, weight: Math.round(weight * 1000) / 1000 })),
    life: scores.parts.find(p => p.key === 'life').items.map(({ key, points }) => ({ key, points })),
    phase: scores.outlook.phase,
    cap: scores.cap?.key ?? null,
    availHours: Math.round(scores.availHours * 100) / 100,
    rec: { kind: scores.rec.kind, label: scores.rec.label },
  }
}

export const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00' }
