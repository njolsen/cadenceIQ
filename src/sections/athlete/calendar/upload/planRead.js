import { PLAN_COLUMNS, PLAN_DAYS, PLAN_ZONES } from '../../../../lib/planFormat'
import { workoutSegments } from '../workout-builder/workoutMath'
import { asWorkout } from '../../overview/planVariants'
import { isFtpTest } from '../../../../lib/ftpTest'

// A plan file's rows → a plan the rider can check (CIQ-87), by plain code: the format is
// lib/planFormat.js (CIQ-86). Nothing is invented: a session missing its time or intensity
// gets a guess the rider sees in amber and can edit, and anything that isn't a plan table is
// refused with the reason.

// Header names an AI chat or a spreadsheet may use for our columns.
const ALIASES = { 'key session': 'key', 'key?': 'key', 'planned tss': 'tss', workout: 'title', session: 'title', name: 'title', description: 'notes', time: 'duration' }
const KEYS = new Set(PLAN_COLUMNS.map(c => c.key))
const colKey = h => { const s = String(h).trim().toLowerCase(); return KEYS.has(s) ? s : ALIASES[s] ?? null }

// The first row that names at least 4 of our columns, with title and a way to place sessions.
export function findHeader(rows) {
  for (let i = 0; i < rows.length; i++) {
    const map = {}
    rows[i].forEach((h, c) => { const k = colKey(h); if (k && map[k] == null) map[k] = c })
    if (Object.keys(map).length < 4) continue
    const missing = []
    if (map.title == null) missing.push('title')
    if (map.date == null && (map.week == null || map.day == null)) missing.push('week and day (or date)')
    if (map.duration == null && map.structure == null) missing.push('duration or structure')
    return { index: i, map, missing }
  }
  return null
}

// --- values ---------------------------------------------------------------------------

const pad = n => String(n).padStart(2, '0')
const isoUtc = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`

// '1:30', '1:30:00', '90', '90 min', '1h30m', '1.5 h', or a spreadsheet's time (0.0625) → minutes.
export function parseDuration(v) {
  const s = String(v ?? '').trim().toLowerCase()
  if (!s) return null
  let m = s.match(/^(\d+):([0-5]\d)(?::([0-5]\d))?$/)
  if (m) return Number(m[1]) * 60 + Number(m[2]) + Number(m[3] ?? 0) / 60
  m = s.replace(/\s+/g, '').match(/^(?:(\d+(?:\.\d+)?)h(?:ours?|rs?)?)?(?:(\d+)m(?:in(?:s|utes?)?)?)?$/)
  if (m && (m[1] || m[2])) return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s)
    if (n > 0 && n < 1) return Math.round(n * 1440) // spreadsheet time of day
    return n > 10 ? n : n * 60 // 90 → minutes, 1.5 → hours
  }
  return null
}

// 'YYYY-MM-DD', 'M/D/YYYY', or a spreadsheet date serial → 'YYYY-MM-DD'.
export function parseDate(v) {
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${pad(m[1])}-${pad(m[2])}`
  if (/^\d{5}(\.0+)?$/.test(s)) return isoUtc(new Date(Date.UTC(1970, 0, 1) + (Number(s) - 25569) * 86400000))
  return null
}

const dayIndex = v => { const s = String(v ?? '').trim().slice(0, 3).toLowerCase(); const i = PLAN_DAYS.findIndex(d => d.toLowerCase() === s); return i < 0 ? null : i }
const isYes = v => ['yes', 'y', 'true', 'x', '1', '★', '*'].includes(String(v ?? '').trim().toLowerCase())
const weekNumber = v => { const s = String(v ?? '').trim(); return /^\d+$/.test(s) && Number(s) > 0 ? Number(s) : null }

export const hmm = min => `${Math.floor(Math.round(min) / 60)}:${pad(Math.round(min) % 60)}`
const stepTime = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return `${h ? `${h}h` : ''}${m || !h ? `${m}m` : ''}` }

// --- structure ------------------------------------------------------------------------

const ZONE_PCT = Object.fromEntries(PLAN_ZONES.map(z => [z.zone.toLowerCase(), z.pct]))

function normalise(text) {
  return String(text).toLowerCase()
    .replace(/×/g, 'x').replace(/@/g, ' ').replace(/ftp/g, '').replace(/zone\s*(\d)/g, 'z$1')
    .replace(/(\d)\s*(?:mins?|minutes?)\b/g, '$1m').replace(/(\d)\s*(?:secs?|seconds?)\b/g, '$1s').replace(/(\d)\s*(?:hrs?|hours?)\b/g, '$1h')
    .replace(/\s*-\s*/g, '-').replace(/\s+%/g, '%').replace(/(\d)\s+([hms])\b/g, '$1$2')
    .replace(/\s+/g, ' ').trim()
}

function splitSteps(text) {
  const out = []; let depth = 0, cur = ''
  for (const ch of text) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if ((ch === ';' || ch === ',') && depth === 0) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  out.push(cur.trim())
  return out.filter(Boolean)
}

const TIME = /^(\d+h)?(\d+m)?(\d+s)?$/
function target(tok) {
  let m = tok.match(/^z([1-7])(?:-z?([1-7]))?$/)
  if (m) { const a = ZONE_PCT[`z${m[1]}`], b = ZONE_PCT[`z${m[2] ?? m[1]}`]; return { lo: a, hi: b } }
  m = tok.match(/^(\d{2,3})(?:-(\d{2,3}))?%$/)
  if (m) return { lo: Number(m[1]), hi: Number(m[2] ?? m[1]) }
  return null
}
function minutesOf(tok) {
  const m = tok.match(TIME)
  if (!m || !tok) return null
  return parseInt(m[1] ?? '0') * 60 + parseInt(m[2] ?? '0') + parseInt(m[3] ?? '0') / 60
}

// One step → { minutes, lo, hi, label } (label: warmup | cooldown | ramp | null).
function parseStep(step) {
  const tokens = step.split(' ')
  const t = target(tokens[tokens.length - 1] ?? '')
  if (!t) throw new Error(`no zone or % in "${step}"`)
  let i = tokens.length - 2, minutes = 0
  while (i >= 0 && minutesOf(tokens[i]) != null) { minutes += minutesOf(tokens[i]); i-- }
  if (!minutes) throw new Error(`no time in "${step}"`)
  const words = tokens.slice(0, i + 1).join(' ')
  const label = /ramp/.test(words) ? 'ramp' : /warm/.test(words) ? 'warmup' : /cool/.test(words) ? 'cooldown' : null
  return { minutes, ...t, label }
}

// Steps → builder blocks (workout-builder/workoutMath shapes).
function toBlocks(steps, ids) {
  const blocks = []
  for (const s of steps) {
    if (s.sets) {
      const inner = toBlocks(s.steps, ids)
      const flat = s.steps.every(x => !x.sets && x.label !== 'ramp')
      const p = x => Math.round((x.lo + x.hi) / 2)
      if (flat && s.steps.length === 2) {
        const [w, r] = s.steps
        blocks.push({ id: ids(), type: 'hard_easy', sets: s.sets, workMin: w.minutes, workFtpPct: p(w), restMin: r.minutes, restFtpPct: p(r) })
      } else if (flat && s.steps.length === 3) {
        const [a, b, c] = s.steps
        blocks.push({ id: ids(), type: 'hard_harder_easy', sets: s.sets, hardMin: a.minutes, hardFtpPct: p(a), harderMin: b.minutes, harderFtpPct: p(b), easyMin: c.minutes, easyFtpPct: p(c) })
      } else {
        for (let n = 0; n < s.sets; n++) blocks.push(...inner.map(b => ({ ...b, id: ids() })))
      }
    } else if (s.label === 'ramp' && s.lo !== s.hi) {
      const steps = Math.max(2, Math.min(6, Math.round(s.minutes / 2)))
      blocks.push({ id: ids(), type: s.lo < s.hi ? 'ramp_up' : 'ramp_down', steps, stepMin: s.minutes / steps, ftpLow: Math.min(s.lo, s.hi), ftpHigh: Math.max(s.lo, s.hi) })
    } else {
      const pct = Math.round((s.lo + s.hi) / 2)
      const type = s.label === 'warmup' || s.label === 'cooldown' ? s.label : pct >= 88 ? 'hard' : 'recovery'
      blocks.push({ id: ids(), type, durationMin: s.minutes, ftpPct: pct })
    }
  }
  return blocks
}

function parseSteps(text) {
  return splitSteps(text).map(step => {
    const rep = step.match(/^(\d+)\s?x\s?\((.*)\)$/) ?? step.match(/^(\d+)\s?x\s(.*)$/)
    if (rep) return { sets: Number(rep[1]), steps: parseSteps(rep[2]) }
    return parseStep(step)
  })
}

// The structure column → { blocks, minutes }. Throws with a short reason.
export function parseStructure(text) {
  let n = 0
  const blocks = toBlocks(parseSteps(normalise(text)), () => `plan-${++n}`)
  return { blocks, minutes: workoutSegments(blocks).reduce((s, g) => s + g.dur, 0) }
}

// --- guesses ----------------------------------------------------------------------------

const GUESSES = [
  [/recover|easy|spin|flush/, 'Z1', 45],
  [/sweet\s?spot|\bss\b/, '88-94%', 60],
  [/threshold|ftp|over.?under/, 'Z4', 60],
  [/vo2|interval/, 'Z5', 60],
  [/sprint/, 'Z6', 60],
  [/tempo/, 'Z3', 60],
  [/race|group|hard|fast|hill|crit|chain/, 'Z3', 120],
  [/long/, 'Z2', 180],
]
// A ride with no structure: one steady step at a zone read from its title (else Z2).
function guessFor(title, minutes) {
  const [, zone, dflt] = GUESSES.find(([re]) => re.test(title.toLowerCase())) ?? [null, 'Z2', 60]
  const min = minutes ?? dflt
  return { duration: hmm(min), structure: `${stepTime(min)} ${zone}` }
}

// --- sessions ---------------------------------------------------------------------------

// Sport names read as PT and mobility (CIQ-214), and its exercises from the notes:
// 'Name: amount; Name: amount' (an item without a colon is a name with no amount).
const MOBILITY_SPORTS = ['mobility', 'pt', 'physio', 'physical therapy', 'stretching', 'stretch', 'yoga']
export const MOBILITY_MIN = 20
export function mobilityExercises(notes) {
  if (!notes || !/[;:]/.test(notes)) return []
  return notes.split(';').map(s => s.trim()).filter(Boolean).slice(0, 30).map((s, i) => {
    const at = s.indexOf(':')
    return { id: i + 1, name: (at < 0 ? s : s.slice(0, at)).trim().slice(0, 80), amount: at < 0 ? '' : s.slice(at + 1).trim().slice(0, 60) }
  }).filter(e => e.name)
}

// A session row's fields (strings, as in the file or as edited) → { ...raw, item, minutes,
// issues, guess, placeable }. item: the calendar workout (bike: builder blocks, scored by
// lib/tss.js through asWorkout; gym: minutes; mobility: minutes + exercises).
export function buildSession(raw) {
  const issues = []
  const title = raw.title.trim() || 'Session'
  if (!raw.title.trim()) issues.push('No title.')
  const date = raw.date ? parseDate(raw.date) : null
  if (raw.date && !date) issues.push(`Date "${raw.date}" not understood (use YYYY-MM-DD).`)
  const week = weekNumber(raw.week), day = dayIndex(raw.day)
  const placeable = Boolean(date || (week && day != null))
  if (!placeable && !raw.date) issues.push('No week and day (or date): it can\'t go on the calendar.')
  const duration = parseDuration(raw.duration)
  if (raw.duration && duration == null) issues.push(`Duration "${raw.duration}" not understood (use h:mm).`)
  const fileTss = Number(raw.tss)
  const tss = raw.tss && Number.isFinite(fileTss) ? fileTss : null
  const notes = raw.notes.trim() || undefined
  let item, guess = null

  const sport = raw.sport.trim().toLowerCase()
  if (MOBILITY_SPORTS.includes(sport)) {
    if (duration == null) { guess = { duration: '0:20', structure: '' }; issues.push('No time given. We guessed 20 min.') }
    const exercises = mobilityExercises(notes)
    item = { type: 'mobility', name: title, duration: Math.round(duration ?? MOBILITY_MIN), exercises, ...(notes && !exercises.length && { notes }) }
  } else if (sport === 'gym' || sport === 'strength') {
    if (duration == null) { guess = { duration: '1:00', structure: '' }; issues.push('No time given. We guessed 1 h.') }
    item = { type: 'gym', name: title, duration: Math.round(duration ?? 60), blocks: [], ...(notes && { notes }) }
  } else {
    let parsed = null
    if (raw.structure.trim()) {
      try { parsed = parseStructure(raw.structure) } catch (e) { issues.push(`Couldn't read the steps: ${e.message}.`) }
    }
    if (parsed && duration != null && Math.abs(parsed.minutes - duration) > Math.max(3, duration * 0.05)) {
      issues.push(`The steps add up to ${hmm(parsed.minutes)}; the plan says ${hmm(duration)}.`)
    }
    if (!parsed) {
      guess = guessFor(title, duration)
      parsed = parseStructure(guess.structure)
      const z = guess.structure.split(' ')[1]
      if (!raw.structure.trim()) issues.push(duration == null ? `No time or intensity given. We guessed ${guess.duration.replace(':00', ' h')}, ${z}.` : `No intensity given. We guessed ${z}.`)
    }
    const w = asWorkout(title, parsed.blocks)
    item = { ...w, ...(tss != null && { tss }), ...(notes && { notes }) }
  }
  return { ...raw, title, date, week: date ? null : week, day: date ? null : day, item, minutes: item.totalMin ?? item.duration, key: isYes(raw.key), issues, guess, placeable }
}

const monday = iso => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoLocal(d) }
const isoLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoLocal(d) }
const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 86400000)
export { monday as mondayOf }

// Rows (from planFiles) → { ok: true, name, phases, weeks, sessions, datedStart, weeksCount }
// or { ok: false, reason }.
export function readPlan(rows, fileName = 'plan') {
  const header = findHeader(rows)
  if (!header) return { ok: false, reason: 'This file isn\'t in the CadenceIQ plan format: no header row with the plan columns (type, week, day, title, duration, structure…).' }
  if (header.missing.length) return { ok: false, reason: `The table is missing columns: ${header.missing.join(', ')}.` }
  const get = (r, k) => (header.map[k] == null ? '' : String(r[header.map[k]] ?? '').trim())
  let name = fileName.replace(/\.[a-z0-9]+$/i, '')
  const phases = [], weeks = [], sessions = []
  rows.slice(header.index + 1).forEach((r, i) => {
    if (r.every(c => !String(c ?? '').trim())) return
    const type = get(r, 'type').toLowerCase()
    if (type === 'plan') { if (get(r, 'title')) name = get(r, 'title'); return }
    if (type === 'phase') {
      const m = get(r, 'week').match(/^(\d+)\s*(?:-|–|to)\s*(\d+)$|^(\d+)$/)
      if (m) phases.push({ name: get(r, 'title') || 'Phase', startWeek: Number(m[1] ?? m[3]), endWeek: Number(m[2] ?? m[3]), focus: get(r, 'notes') || null })
      return
    }
    if (type === 'week') {
      const week = weekNumber(get(r, 'week'))
      const tss = Number(get(r, 'tss'))
      if (week) weeks.push({ week, tssTarget: get(r, 'tss') && Number.isFinite(tss) ? tss : null, note: get(r, 'notes') || null })
      return
    }
    if (type && type !== 'session') return // a row type we don't know: not a session
    const raw = Object.fromEntries(['week', 'day', 'date', 'title', 'sport', 'duration', 'structure', 'key', 'tss', 'notes'].map(k => [k, get(r, k)]))
    sessions.push({ ref: i + 1, ...buildSession(raw) })
  })
  if (!sessions.length) return { ok: false, reason: 'The table has the plan columns but no sessions in it.' }
  const dates = sessions.map(s => s.date).filter(Boolean).sort()
  const datedStart = dates.length ? monday(dates[0]) : null
  const weekOf = s => (s.date ? Math.floor(daysBetween(datedStart, s.date) / 7) + 1 : s.week)
  for (const s of sessions) s.planWeek = weekOf(s)
  const weeksCount = Math.max(1, ...sessions.map(s => s.planWeek ?? 0), ...phases.map(p => p.endWeek), ...weeks.map(w => w.week))
  return { ok: true, name, phases, weeks, sessions, datedStart, allDated: dates.length === sessions.length, weeksCount }
}

// After the rider edits a session: rebuild it from its edited fields.
export function editSession(draft, ref, fields) {
  const sessions = draft.sessions.map(s => {
    if (s.ref !== ref) return s
    const raw = { week: s.week == null ? '' : String(s.week), day: s.day == null ? '' : PLAN_DAYS[s.day], date: s.date ?? '', title: s.title, sport: s.sport, duration: s.duration, structure: s.structure, key: s.key ? 'yes' : '', tss: s.tss, notes: s.notes, ...fields }
    const next = { ref, ...buildSession(raw), edited: true }
    next.planWeek = next.date ? (draft.datedStart ? Math.floor(daysBetween(draft.datedStart, next.date) / 7) + 1 : 1) : next.week
    return next
  })
  return { ...draft, sessions }
}

// A rest day from Plan settings (CIQ-221): a day of the plan the rider can't ride.
export const REST_DAY = { type: 'rest', name: 'Rest day' }

// Where the sessions go: week 1 is the week of `startDate` (or of the first dated session),
// Monday to Sunday. Past days are skipped. A day that already holds a race or a workout is a
// clash: the plan's sessions there are left out unless resolve[date] is 'both' (CIQ-221), so a
// race day never gets a session unasked. Every day of the plan's weeks left without a ride or
// strength session gets a Rest day (CIQ-222), except past days and days already holding something.
// → { planStart, weeksCount, toAdd: [{ date, item }], past, rest (rest days added),
//     clashes: [{ date, sessions: [titles], races: [names], workouts: [names], choice: 'skip' | 'both' }], unplaced }
export function placePlan(draft, { startDate, today, workouts = {}, races = [], resolve = {} }) {
  const planStart = draft.allDated ? draft.datedStart : [monday(startDate), draft.datedStart].filter(Boolean).sort()[0]
  const toAdd = [], byDate = {}
  let past = 0, unplaced = 0, rest = 0
  const existingOn = date => ({
    races: races.filter(r => r.date === date).map(r => r.name),
    workouts: (workouts[date] ?? []).map(w => w.name ?? (w.type === 'gym' ? 'Gym' : 'Workout')),
  })
  for (const s of draft.sessions) {
    if (!s.placeable) { unplaced++; continue }
    const date = s.date ?? addDays(monday(startDate), (s.week - 1) * 7 + s.day)
    if (date < today) { past++; continue }
    const existing = existingOn(date)
    if (existing.races.length || existing.workouts.length) {
      const c = (byDate[date] ??= { date, sessions: [], ...existing, choice: resolve[date] === 'both' ? 'both' : 'skip' })
      c.sessions.push(s.title)
      if (c.choice === 'skip') continue
    }
    toAdd.push({ date, item: { ...s.item, ...(s.key && { keySession: true }) } })
  }
  const training = new Set(toAdd.filter(a => a.item.type === 'bike' || a.item.type === 'gym').map(a => a.date))
  const base = draft.allDated ? draft.datedStart : monday(startDate)
  for (let i = 0; i < draft.weeksCount * 7; i++) {
    const date = addDays(base, i)
    const existing = existingOn(date)
    if (date < today || training.has(date) || existing.races.length || existing.workouts.length) continue
    toAdd.push({ date, item: { ...REST_DAY } })
    rest++
  }
  toAdd.sort((a, b) => a.date.localeCompare(b.date))
  const lastWeek = toAdd.length ? Math.floor(daysBetween(planStart, toAdd[toAdd.length - 1].date) / 7) + 1 : 1
  const clashes = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date))
  return { planStart, weeksCount: Math.max(draft.weeksCount, lastWeek), toAdd, past, rest, clashes, unplaced }
}

// --- FTP test (CIQ-138) ---------------------------------------------------------------

// The built-in ramp test the upload offers when the rider has no FTP and the plan doesn't test.
export const RAMP_TEST = { title: 'FTP test (ramp)', duration: '0:40', structure: 'warm-up 10m Z1-Z2; ramp 20m 50-120%; cool-down 10m Z1' }

// No FTP on the profile and no test in the plan's first 2 weeks.
export function missingFtpTest(draft, ftp) {
  if (ftp) return false
  return !draft.sessions.some(s => s.planWeek != null && s.planWeek <= 2 && isFtpTest(s.title))
}

// The ramp test on the first day of week 1 with no session (else Tuesday), as a key session.
export function addFtpTest(draft) {
  const dated = draft.allDated && draft.datedStart
  const used = new Set(draft.sessions.filter(s => s.planWeek === 1).map(s => (s.date ? daysBetween(draft.datedStart, s.date) : s.day)))
  const day = [0, 1, 2, 3, 4, 5, 6].find(d => !used.has(d)) ?? 1
  const raw = {
    week: dated ? '' : '1', day: dated ? '' : PLAN_DAYS[day], date: dated ? addDays(draft.datedStart, day) : '',
    title: RAMP_TEST.title, sport: 'bike', duration: RAMP_TEST.duration, structure: RAMP_TEST.structure, key: 'yes', tss: '',
    notes: 'Ramp test: 1 minute steps until you can\'t hold the power. Your FTP is 75% of your best 1-minute power.',
  }
  const ref = Math.max(0, ...draft.sessions.map(s => s.ref)) + 1
  const session = { ref, ...buildSession(raw), planWeek: 1, edited: true, ftpTest: true }
  return { ...draft, sessions: [...draft.sessions, session] }
}
