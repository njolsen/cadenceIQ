// CadenceIQ builds my plan (CIQ-183): Build my plan's answers → a full training plan, by plain
// rules, no AI. Pure. The season plan's periodisation (season/seasonPlan.js: base, build, peak,
// taper and race week back from the A race, 3:1 loading) sets each week's block and target
// TSS; each week is filled from the workout library (workoutLibrary.js) on the rider's days:
// the long ride on their long ride day, key sessions only after easier days, every session
// inside the day's time and the week inside the hours they can train. The plan is written as
// the CadenceIQ plan file's rows (lib/planFormat.js) and read by the upload's readPlan(), so it
// opens in the same Check and Add steps as an uploaded plan, editable.
import { PLAN_COLUMNS, PLAN_DAYS } from '../../../../lib/planFormat'
import { TESTS, cleanIntake, ftpUnknown, intakeMissing } from '../../../../lib/planIntake'
import { toIsoDate } from '../../../../lib/dates'
import { EASE_OFF, PHASES, seasonPlan } from '../../season/seasonPlan'
import { addDays, hmm, mondayOf, readPlan } from '../upload/planRead'
import { STRENGTH_MIN, ftpTest, intervalSession, mobility, openers, race, steady, strength } from './workoutLibrary'

// Every number the builder uses.
export const BUILD = {
  TSS_PER_HOUR: 45,        // the biggest week's TSS per hour the rider can train (mostly Z2, two key sessions)
  NOW_TSS_PER_HOUR: 45,    // TSS per hour of what they ride now, when they only give hours
  RAMP_MAX: 1.1,           // a loading week's target is at most 10% above the last one (and what they ride now)
  FIT: 0.1,                // every week lands within 10% of its target
  DEFAULT_DAYS: ['Tue', 'Wed', 'Thu', 'Sat', 'Sun'],
  DEFAULT_LONG_DAY: 'Sat',
  DEFAULT_WEEKDAY_MAX: 90, // minutes, Monday to Friday
  WEEKEND_MAX: 180,        // a weekend day that isn't the long ride
  LONG_MIN: 90,            // a long ride in base, build and peak (60 otherwise)
  LONG_MAX: 300,
  LONG_SHARE: 0.45,        // the long ride is at most this share of the week's hours
  ENDURANCE_MIN: 45,
  RECOVERY_MIN: 40,        // the day after the long ride or a race
  STEP: 5,                 // steady sessions in 5-minute steps
}

// Each block's key sessions (interval types in workoutLibrary.INTERVALS), most important first.
export const KEYS = {
  base: ['sweetSpot', 'tempo'],
  build: ['threshold', 'vo2'],
  peak: ['vo2', 'overUnders'],
  taper: ['vo2', 'sprints'],
  race: [],
  recovery: [],
  transition: [],
}
const LOADING = new Set(['base', 'build', 'peak'])
const STRENGTH = { 'Once a week': 1, 'Twice a week': 2, 'Three times a week': 3 }
const TEST_KIND = Object.fromEntries(TESTS.filter(t => ['ramp', '20min', '8min'].includes(t.value)).map(t => [t.label, t.value]))
// Order to try key days in: Tuesday, Thursday, Wednesday, Friday, Monday, then the weekend.
const KEY_ORDER = [1, 3, 2, 4, 0, 5, 6]

const round = (n, step) => Math.round(n / step) * step
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)

// The answers' target events ("Name, date, A" per line, as Build my plan fills them) → races
// { id, name, date, priority: 'A Race' | 'B Race' | 'C Race' }. Lines without a date with a
// year are left out.
export function parseEvents(text) {
  return String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean).flatMap((line, i) => {
    const parts = line.split(',').map(s => s.trim())
    if (parts.length < 2) return []
    const letter = parts.at(-1).toUpperCase()
    const hasLetter = ['A', 'B', 'C'].includes(letter)
    const dateText = (hasLetter ? parts.slice(1, -1) : parts.slice(1)).join(', ')
    let date = null
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) date = dateText
    else if (/\d{4}/.test(dateText)) {
      const d = new Date(dateText)
      if (!Number.isNaN(d.getTime())) date = toIsoDate(d)
    }
    return date ? [{ id: `event-${i + 1}`, name: parts[0] || 'Race', date, priority: `${hasLetter ? letter : 'C'} Race` }] : []
  })
}

// Each plan week's block: { phase, blockWeek, easeOff, share } (share of the biggest weeks).
// With an A race, the season plan's; without one, base then build in 3:1, the last week easier.
export function planWeeks(start, count, events) {
  const season = { start, end: addDays(start, count * 7 - 1), plan: { weeklyTss: 1000 } }
  const sp = seasonPlan({ season, races: events })
  if (sp.status === 'ok') return sp.weeks.map(w => ({ phase: w.phase, blockWeek: w.blockWeek, easeOff: w.easeOff, share: w.planned / 1000 }))
  const base = count <= 4 ? count : Math.min(12, Math.ceil(count / 2))
  return Array.from({ length: count }, (_, i) => {
    const phase = i < base ? 'base' : 'build'
    const blockWeek = phase === 'base' ? i + 1 : i - base + 1
    const easeOff = blockWeek % 4 === 0 || (count >= 3 && i === count - 1)
    const ramp = PHASES[phase].ramp
    return { phase, blockWeek, easeOff, share: easeOff ? EASE_OFF : ramp[Math.min((blockWeek - 1) % 4, ramp.length - 1)] }
  })
}

// Each week's target TSS: the share of the biggest week (the hours they can train ×
// TSS_PER_HOUR), loading weeks never more than RAMP_MAX above the last one or what they ride
// now, easier weeks a share of the level reached.
export function weekTargets(weeks, { hoursPlanned, now }) {
  const top = Math.max(...weeks.map(w => w.share))
  const full = (hoursPlanned * BUILD.TSS_PER_HOUR) / top
  let last = null
  return weeks.map(w => {
    let t = w.share * full
    if (LOADING.has(w.phase) && !w.easeOff) {
      const cap = last ? last.tss * BUILD.RAMP_MAX : now ? now * BUILD.RAMP_MAX : Infinity
      t = Math.min(t, cap)
      last = { tss: t, share: w.share }
    } else if (last) t = Math.min(t, w.share * (last.tss / last.share))
    else if (now) t = Math.min(t, now)
    return round(t, BUILD.STEP)
  })
}

// The weeks with an FTP test: none unless the FTP is unknown or the rider picked a test;
// then week 1 and the retests they asked for (never in taper or race week).
export function testWeeks(a, weeks) {
  const unknown = ftpUnknown(a)
  const kind = TEST_KIND[a.testMethod] ?? (unknown ? 'ramp' : null)
  if (!kind) return { kind: null, weeks: new Set() }
  const retest = a.retest ?? (unknown ? 'Every 6 weeks' : 'Only at the start')
  const out = new Set([0])
  weeks.forEach((w, i) => {
    if (i === 0 || ['taper', 'race'].includes(w.phase)) return
    if (retest === 'Every 6 weeks' && i % 6 === 0) out.add(i)
    if (retest === 'At the start of each block' && w.phase !== weeks[i - 1].phase && LOADING.has(w.phase)) out.add(i)
  })
  return { kind, weeks: out }
}

const dayCap = (d, { longDay, weekdayMax }) => (d === longDay ? BUILD.LONG_MAX : d < 5 ? weekdayMax : Math.max(weekdayMax, BUILD.WEEKEND_MAX))

// One week → { sessions: [{ day, ...session }], tss, target }.
// ctx: { days (indices), longDay, weekdayMax, hoursPlanned, maxKeys, strengthCount, mobilityCount }.
export function buildWeek({ week, target, races = [], test = null, firstTest = false }, ctx) {
  const slots = Array(7).fill(null)
  const hard = new Set() // keys, the long ride and races: what a key session must not follow or precede
  const train = new Set(ctx.days)

  for (const r of races) {
    slots[r.day] = race(r.name, r.priority[0]); hard.add(r.day)
    if (r.priority !== 'C Race' && r.day > 0 && train.has(r.day - 1) && !slots[r.day - 1]) slots[r.day - 1] = openers()
  }
  const raceWeek = week.phase === 'race'
  if (train.has(ctx.longDay) && !slots[ctx.longDay] && !raceWeek) { slots[ctx.longDay] = { kind: 'long' }; hard.add(ctx.longDay) }

  // Key sessions: the test first, then the block's; one fewer per race, one in easier weeks.
  const level = LOADING.has(week.phase) && !week.easeOff ? week.blockWeek - 1 : 0
  let keys = firstTest ? [] : KEYS[week.phase].slice(0, week.easeOff ? 1 : undefined)
  if (test) keys = ['test', ...keys]
  keys = keys.slice(0, Math.max(test ? 1 : 0, (week.easeOff ? 1 : ctx.maxKeys) - races.length))
  for (const type of keys) {
    const d = KEY_ORDER.find(d => train.has(d) && !slots[d] && !hard.has((d + 6) % 7) && !hard.has((d + 1) % 7))
    if (d == null) break
    const s = type === 'test' ? ftpTest(test) : intervalSession(type, level, dayCap(d, ctx))
    if (!s) continue
    slots[d] = s; hard.add(d)
  }

  // Everything else they can ride: easy, a recovery spin the day after the long ride or a race.
  for (const d of ctx.days) {
    if (slots[d]) continue
    const after = slots[(d + 6) % 7]
    slots[d] = { kind: after && (after.kind === 'long' || (after.kind === 'race' && d > 0)) ? 'recovery' : 'endurance' }
  }

  // Strength on easy days that don't come before a key session, lighter late in the plan.
  const strengthCount = raceWeek ? 0 : ['peak', 'taper'].includes(week.phase) ? Math.min(1, ctx.strengthCount) : ctx.strengthCount
  const gym = new Set()
  for (const d of [...ctx.days].sort((x, y) => KEY_ORDER.indexOf(x) - KEY_ORDER.indexOf(y))) {
    if (gym.size >= strengthCount) break
    if (['endurance', 'recovery'].includes(slots[d]?.kind) && !hard.has((d + 1) % 7)) gym.add(d)
  }

  const built = fitWeek(slots, gym, target, week, ctx)
  // Mobility: short and done at home, so it fits beside anything but a key session or a race and
  // counts against no time: rest days first, then recovery spins, then easy days.
  const taken = new Set(built.sessions.filter(s => s.sport === 'mobility').map(s => s.day))
  const free = d => !hard.has(d) && !gym.has(d) && !taken.has(d)
  const rank = d => (!train.has(d) ? 0 : slots[d]?.kind === 'recovery' ? 1 : 2)
  const mob = [0, 1, 2, 3, 4, 5, 6].filter(free).sort((x, y) => rank(x) - rank(y) || x - y).slice(0, ctx.mobilityCount ?? 0)
  if (!mob.length) return built
  const sessions = [...built.sessions, ...mob.map(d => ({ day: d, ...mobility() }))]
  sessions.sort((a, b) => a.day - b.day || OFF_BIKE(a) - OFF_BIKE(b))
  return { ...built, sessions }
}

const OFF_BIKE = s => (s.sport === 'gym' || s.sport === 'mobility' ? 1 : 0)

// Sizes the long ride and easy days so the week lands on its target TSS, inside each day's
// time and the week's hours; a target the time can't reach (or the fixed sessions pass) is
// set to what the sessions add up to.
function fitWeek(slots, gym, target, week, ctx) {
  const capOf = d => dayCap(d, ctx) - (gym.has(d) ? STRENGTH_MIN : 0)
  const fixed = [], variable = []
  slots.forEach((s, d) => {
    if (!s) return
    if (s.kind === 'recovery') fixed.push({ day: d, ...steady.recovery(Math.min(BUILD.RECOVERY_MIN, round(capOf(d), BUILD.STEP))) })
    else if (s.kind === 'long' || s.kind === 'endurance') variable.push({ day: d, kind: s.kind, cap: s.kind === 'long' ? Math.min(BUILD.LONG_MAX, capOf(d), Math.max(BUILD.LONG_MIN, Math.floor(ctx.hoursPlanned * 60 * BUILD.LONG_SHARE / BUILD.STEP) * BUILD.STEP)) : capOf(d) })
    else fixed.push({ day: d, ...s })
  })
  const loading = LOADING.has(week.phase)
  const longMin = loading ? BUILD.LONG_MIN : 60
  for (const v of variable) v.min = Math.min(v.cap, v.kind === 'long' ? longMin : BUILD.ENDURANCE_MIN)

  const rate = steady.endurance(60).tss / 60 // TSS a minute of Z2
  const fixedTss = fixed.reduce((t, s) => t + s.tss, 0)
  const fixedMin = fixed.reduce((t, s) => t + s.minutes, 0) + gym.size * STRENGTH_MIN
  let want = Math.max(0, (target - fixedTss) / rate)
  want = Math.min(want, ctx.hoursPlanned * 60 - fixedMin)

  // Too little to fill: drop easy days (latest first) until the minimums fit.
  let pool = variable.filter(v => v.min > 0)
  while (pool.reduce((t, v) => t + v.min, 0) > want && pool.some(v => v.kind === 'endurance')) {
    const drop = [...pool].reverse().find(v => v.kind === 'endurance')
    pool = pool.filter(v => v !== drop)
  }
  // Then share the minutes out: the long ride its share, the easy days the rest, each capped.
  const long = pool.find(v => v.kind === 'long')
  const easy = pool.filter(v => v.kind === 'endurance')
  const minutes = new Map(pool.map(v => [v, v.min]))
  let left = Math.max(0, want - pool.reduce((t, v) => t + v.min, 0))
  if (long) {
    const share = 1 / (1 + 0.6 * easy.length)
    const add = Math.min(long.cap - long.min, left * share)
    minutes.set(long, long.min + add); left -= add
  }
  for (let i = 0; i < 3 && left > 1; i++) { // spread evenly, then pour what's capped back in
    const open = easy.filter(v => minutes.get(v) < v.cap)
    if (!open.length) break
    const each = left / open.length
    for (const v of open) { const add = Math.min(v.cap - minutes.get(v), each); minutes.set(v, minutes.get(v) + add); left -= add }
  }
  if (long && left > 1) minutes.set(long, Math.min(long.cap, minutes.get(long) + left))

  const sessions = [...fixed]
  for (const [v, m] of minutes) {
    const min = Math.max(BUILD.STEP, Math.floor(Math.min(m + 0.5, v.cap) / BUILD.STEP) * BUILD.STEP)
    sessions.push({ day: v.day, ...(v.kind === 'long' ? steady.long(min, { tempo: ['build', 'peak'].includes(week.phase) }) : steady.endurance(min)) })
  }
  for (const d of gym) sessions.push({ day: d, ...strength() })
  sessions.sort((a, b) => a.day - b.day || (a.sport === 'gym') - (b.sport === 'gym'))
  const tss = Math.round(sessions.reduce((t, s) => t + s.tss, 0))
  const fits = target > 0 && Math.abs(tss - target) <= target * BUILD.FIT
  return { sessions, tss, target: fits ? target : round(tss, BUILD.STEP), adjusted: !fits }
}

const KEY_KINDS = new Set(['key', 'race'])
const isKey = (s, phase) => KEY_KINDS.has(s.kind) || (s.kind === 'long' && LOADING.has(phase))

// The answers → { ok: true, rows, weeks: [{ week, phase, target, tss, adjusted }] } or
// { ok: false, reason }. rows: the plan file (header first) for readPlan().
export function buildPlanRows(answers) {
  const a = cleanIntake(answers)
  const missing = intakeMissing(a)
  if (missing.length) return { ok: false, reason: `Still needed: ${missing.join(', ')}.` }
  const start = mondayOf(a.startDate)
  const count = a.weeks
  const events = parseEvents(a.events).filter(e => e.date >= start && e.date <= addDays(start, count * 7 - 1))
  const weeks = planWeeks(start, count, events)
  const now = a.tssNow ?? (a.hoursNow ? a.hoursNow * BUILD.NOW_TSS_PER_HOUR : null)
  const targets = weekTargets(weeks, { hoursPlanned: a.hoursPlanned, now: now || null })
  const tests = testWeeks(a, weeks)
  const days = (a.trainingDays?.length ? a.trainingDays : BUILD.DEFAULT_DAYS).map(d => PLAN_DAYS.indexOf(d))
  const longName = a.longDay && days.includes(PLAN_DAYS.indexOf(a.longDay)) ? a.longDay
    : days.includes(PLAN_DAYS.indexOf(BUILD.DEFAULT_LONG_DAY)) ? BUILD.DEFAULT_LONG_DAY : PLAN_DAYS[days.at(-1)]
  const ctx = {
    days,
    longDay: PLAN_DAYS.indexOf(longName),
    weekdayMax: a.weekdayMax ?? BUILD.DEFAULT_WEEKDAY_MAX,
    hoursPlanned: a.hoursPlanned,
    maxKeys: a.experience === 'Under a year' || days.length <= 3 ? 1 : 2,
    strengthCount: STRENGTH[a.strength] ?? 0,
    mobilityCount: STRENGTH[a.mobility] ?? 0,
  }

  const row = o => PLAN_COLUMNS.map(c => (o[c.key] == null ? '' : String(o[c.key])))
  const name = (a.mainGoal ?? '').split('\n')[0].slice(0, 60).trim() || 'My training plan'
  const rows = [PLAN_COLUMNS.map(c => c.label), row({ type: 'plan', title: name })]
  // Phases: runs of weeks in one block.
  weeks.forEach((w, i) => {
    if (i > 0 && weeks[i - 1].phase === w.phase) return
    let end = i
    while (end + 1 < weeks.length && weeks[end + 1].phase === w.phase) end++
    rows.push(row({ type: 'phase', week: end > i ? `${i + 1}-${end + 1}` : `${i + 1}`, title: PHASES[w.phase].label, notes: PHASES[w.phase].focus }))
  })

  const summary = []
  weeks.forEach((w, i) => {
    const monday = addDays(start, i * 7)
    const weekRaces = events.filter(e => e.date >= monday && e.date <= addDays(monday, 6)).map(e => ({ ...e, day: daysBetween(monday, e.date) }))
    const test = tests.weeks.has(i) ? tests.kind : null
    const built = buildWeek({ week: w, target: targets[i], races: weekRaces, test, firstTest: i === 0 && test && ftpUnknown(a) }, ctx)
    summary.push({ week: i + 1, phase: w.phase, target: built.target, tss: built.tss, adjusted: built.adjusted })
    rows.push(row({ type: 'week', week: i + 1, tss: built.target, notes: w.easeOff ? 'Easier week: absorb the work' : i === 0 && test && ftpUnknown(a) ? 'Easy riding by feel until the FTP test' : '' }))
    for (const s of built.sessions) {
      rows.push(row({
        week: i + 1, day: PLAN_DAYS[s.day], title: s.title, sport: s.sport ?? 'bike', duration: hmm(s.minutes),
        structure: OFF_BIKE(s) ? '' : s.structure, key: isKey(s, w.phase) ? 'yes' : '', notes: s.notes,
      }))
    }
  })
  return { ok: true, name, rows, weeks: summary }
}

// The answers → a plan draft for the upload's Check step ({ ...readPlan(), source: 'built',
// startDate }) or { ok: false, reason }.
export function buildPlan(answers) {
  const built = buildPlanRows(answers)
  if (!built.ok) return built
  const plan = readPlan(built.rows, built.name)
  if (!plan.ok) return plan
  return { ...plan, source: 'built', startDate: cleanIntake(answers).startDate }
}
