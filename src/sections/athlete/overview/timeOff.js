// Time off for the most serious stress, illness or injury (CIQ-181). Pure, no React.
//
// The lighter levels only take readiness down (readiness.js). The most severe level of each
// asks a few quick questions (FOLLOW_UP), and estimateTimeOff() turns the answers into days
// off training, saved with the day as `timeOff` (scheduleApi.js). CIQ-182 uses it to clear
// the plan, check in each morning and ease back in. Rules of thumb, not medical advice.

// CIQ-182 (planAdjust.js) reads the saved record to clear and ease the plan; the record also
// keeps the morning check-ins (`checks`, `endsOn`), Undo (`undone`) and race decisions (`races`).

// The level of each item that asks for more.
export const SEVERE = { stress: 'severe', illness: 'severe', injury: 'severe' }
export const isSevere = (kind, level) => SEVERE[kind] === level

// mode: 'off' = no training; 'easy' = easy riding only.
// ── Illness: no training with a fever, then a day without one before riding again.
export const ILLNESS_DAYS = { fever: 7, belowNeck: 5, aboveNeck: 3 }
// ── Injury: off the bike while it stops you riding; easy riding while it doesn't.
export const INJURY_DAYS = { cantWalk: 21, cantRide: 14, easyOnly: 7, cleared: 3 }
// ── Stress: training drops to easy riding for as long as it lasts, then a check-in.
export const STRESS_DAYS = { days: 2, week: 5, weeks: 7, unknown: 3 }
// Fewest days an estimate can be: illness and injury counts what's already gone by.
export const MIN_DAYS = 2

const opts = (...pairs) => pairs.map(([value, label]) => ({ value, label }))
const YES_NO = opts(['yes', 'Yes'], ['no', 'No'])

// The questions, in order; each is a segmented choice. `when` shows one only after another answer.
export const FOLLOW_UP = {
  illness: [
    { key: 'where', label: 'Where is it?', options: opts(['above', 'Head only (nose, throat)'], ['below', 'Chest, stomach or body aches']) },
    { key: 'fever', label: 'Fever?', options: YES_NO },
    { key: 'daysSoFar', label: 'Unwell for', options: opts(['0', 'Started today'], ['1', '1 day'], ['2', '2 days'], ['3', '3+ days']) },
  ],
  injury: [
    { key: 'area', label: 'Where?', options: opts(['knee', 'Knee'], ['back', 'Back or neck'], ['hip', 'Hip'], ['shoulder', 'Shoulder or arm'], ['ankle', 'Ankle or foot'], ['other', 'Other']) },
    { key: 'ride', label: 'Can you ride?', options: opts(['easy', 'Easy riding is fine'], ['no', 'No']) },
    { key: 'walk', label: 'Can you walk normally?', options: YES_NO, when: a => a.ride === 'no' },
    { key: 'cleared', label: 'Cleared to train by a professional?', options: opts(['yes', 'Yes'], ['no', 'No'], ['unseen', 'Not seen anyone']) },
  ],
  stress: [
    { key: 'cause', label: 'What\'s going on?', options: opts(['work', 'Work'], ['family', 'Family'], ['travel', 'Travel'], ['other', 'Other']) },
    { key: 'howLong', label: 'For how long?', options: opts(['days', 'A few days'], ['week', 'About a week'], ['weeks', 'Weeks'], ['unknown', 'Not sure']) },
  ],
}

// The questions to show for the answers so far.
export const questionsFor = (kind, answers = {}) => (FOLLOW_UP[kind] ?? []).filter(q => !q.when || q.when(answers))

// answers → { days, mode, reason }. Missing answers take the cautious side.
export function estimateTimeOff(kind, answers = {}) {
  if (kind === 'illness') {
    const sofar = Math.min(Number(answers.daysSoFar) || 0, 3)
    const [base, why] = answers.fever === 'yes' ? [ILLNESS_DAYS.fever, 'a fever: no training until a day without one']
      : answers.where === 'above' ? [ILLNESS_DAYS.aboveNeck, 'a cold above the neck']
      : [ILLNESS_DAYS.belowNeck, 'illness below the neck']
    const days = Math.max(MIN_DAYS, base - sofar)
    return { days, mode: 'off', reason: `About ${days} days off for ${why}${sofar ? `, ${sofar} day${sofar === 1 ? '' : 's'} already gone` : ''}.` }
  }
  if (kind === 'injury') {
    if (answers.cleared === 'yes') return { days: INJURY_DAYS.cleared, mode: 'easy', reason: `Cleared to train: ${INJURY_DAYS.cleared} days of easy riding to see how it holds up.` }
    if (answers.ride === 'easy') return { days: INJURY_DAYS.easyOnly, mode: 'easy', reason: `About ${INJURY_DAYS.easyOnly} days of easy riding only, while it settles.` }
    const days = answers.walk === 'no' ? INJURY_DAYS.cantWalk : INJURY_DAYS.cantRide
    return { days, mode: 'off', reason: `About ${days} days off the bike${answers.walk === 'no' ? ' (you can\'t walk normally)' : ''}; see a professional before riding again.` }
  }
  if (kind === 'stress') {
    const days = STRESS_DAYS[answers.howLong] ?? STRESS_DAYS.unknown
    return { days, mode: 'easy', reason: `About ${days} days of easy riding while things are this heavy, then a check-in.` }
  }
  return null
}

// What's saved with the day, under day.timeOff[kind]: { kind, answers, days, mode, reason, from }.
export function timeOffRecord(kind, answers, from) {
  const est = estimateTimeOff(kind, answers)
  return est ? { kind, answers: cleanAnswers(kind, answers), ...est, from } : null
}

// ── The rider's own days (CIQ-266). These levels offer Need time off?, with a days counter
// the rider sets; the questions above only help fill it in.
export const TIME_OFF_LEVELS = { illness: ['sick', 'severe'], injury: ['minor', 'severe'], stress: ['severe'] }
export const offersTimeOff = (kind, level) => (TIME_OFF_LEVELS[kind] ?? []).includes(level)
// The most days one time off can be set to.
export const MAX_DAYS = 42
export const clampDays = n => Math.min(MAX_DAYS, Math.max(1, Math.round(Number(n) || 1)))
// Before any answer: the lighter levels start smaller than the cautious estimate.
export const LIGHT_START = { illness: { days: ILLNESS_DAYS.aboveNeck, mode: 'off' }, injury: { days: INJURY_DAYS.easyOnly, mode: 'easy' } }

// What the counter starts at: the estimate from the answers, else a start for the level.
export function suggestTimeOff(kind, level, answers = {}) {
  const asked = Object.keys(cleanAnswers(kind, answers)).length > 0
  if (!asked && !isSevere(kind, level) && LIGHT_START[kind]) return { ...LIGHT_START[kind] }
  const est = estimateTimeOff(kind, answers)
  return est && { days: est.days, mode: est.mode }
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
export const chosenReason = (days, mode) => `You set ${plural(days, 'day')} ${mode === 'easy' ? 'of easy riding only' : 'off training'}.`

// The patch saving the rider's days and mode for one item, from `from`. Answers given are kept
// with it; Undo and race decisions stay; a new count starts the end afresh.
export function chosenPatch(day, kind, { days, mode, answers }, from) {
  const was = day?.timeOff?.[kind]
  const n = clampDays(days)
  const m = mode === 'easy' ? 'easy' : 'off'
  const rec = { kind, answers: cleanAnswers(kind, answers ?? was?.answers), days: n, mode: m, reason: chosenReason(n, m), from, chosen: true }
  for (const k of ['undone', 'races']) if (was?.[k] != null) rec[k] = was[k]
  return { timeOff: { ...(day?.timeOff ?? {}), [kind]: rec } }
}

// No time off for this item: kept, so the question doesn't come back today.
export function declinePatch(day, kind, from) {
  return { timeOff: { ...(day?.timeOff ?? {}), [kind]: { kind, declined: true, from } } }
}

// Changing a saved time off later (the Overview's time-off card): the days count from its start.
// The end can't be set before yesterday (today is then the first day back).
export function fewestDays(record, today) {
  return Math.max(1, Math.round((new Date(`${today}T12:00:00`) - new Date(`${record.from}T12:00:00`)) / 864e5))
}
export function withDays(record, days, today) {
  const n = Math.max(today ? fewestDays(record, today) : 1, clampDays(days))
  const { endsOn: _endsOn, ...rest } = record
  return { ...rest, days: n, reason: chosenReason(n, record.mode), chosen: true }
}
export function withMode(record, mode) {
  const m = mode === 'easy' ? 'easy' : 'off'
  return { ...record, mode: m, reason: chosenReason(totalDays(record), m), chosen: true }
}
// How many days the time off runs now (the morning check-ins can have moved its end).
export function totalDays(record) {
  const end = timeOffEnd(record)
  return end ? Math.round((new Date(`${end}T12:00:00`) - new Date(`${record.from}T12:00:00`)) / 864e5) + 1 : record.days
}

// The patch for a new level: a level that offers time off keeps it; below that, it goes.
export function levelPatch(day, kind, level) {
  if (offersTimeOff(kind, level)) return { [kind]: level }
  const rest = Object.fromEntries(Object.entries(day?.timeOff ?? {}).filter(([k]) => k !== kind))
  return { [kind]: level, timeOff: Object.keys(rest).length ? rest : null }
}

// The patch saving one item's answers (null answers = skipped: estimate from nothing asked).
// New answers keep the rider's Undo and race decisions (CIQ-182).
export function answersPatch(day, kind, answers, from) {
  const was = day?.timeOff?.[kind]
  const rec = timeOffRecord(kind, answers ?? {}, from)
  const kept = Object.fromEntries(['undone', 'races'].filter(k => was?.[k] != null).map(k => [k, was[k]]))
  return { timeOff: { ...(day?.timeOff ?? {}), [kind]: rec && { ...rec, ...kept } } }
}

// The longest time off saved for a day, or null (what CIQ-182 plans around).
export function longestTimeOff(day) {
  const recs = Object.values(day?.timeOff ?? {}).filter(Boolean)
  return recs.length ? recs.reduce((a, b) => (b.days > a.days ? b : a)) : null
}

// Only known questions and options are kept.
export function cleanAnswers(kind, answers = {}) {
  const out = {}
  for (const q of FOLLOW_UP[kind] ?? []) {
    const v = answers[q.key]
    if (q.options.some(o => o.value === v)) out[q.key] = v
  }
  return out
}

const shift = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// The last day of the time off (inclusive) for a record starting on `from` ('YYYY-MM-DD'):
// the estimate, or where the morning check-ins moved it (`endsOn`, CIQ-182).
export function timeOffEnd(record) {
  if (!record?.from) return null
  if (record.endsOn) return record.endsOn
  return record.days ? shift(record.from, record.days - 1) : null
}

// ── The morning check-in while off (CIQ-182). Each answer is kept in `checks` by date.
// Still not right: the time off runs through tomorrow at least.
export const STILL_OFF_DAYS = 2
export function stillOff(record, today) {
  const end = timeOffEnd(record)
  const atLeast = shift(today, STILL_OFF_DAYS - 1)
  return { ...record, endsOn: end && end > atLeast ? end : atLeast, checks: { ...(record.checks ?? {}), [today]: 'still' } }
}
// Feeling better: the time off ended yesterday, so today starts the way back.
export function feelingBetter(record, today) {
  const y = shift(today, -1)
  return { ...record, endsOn: y < record.from ? record.from : y, checks: { ...(record.checks ?? {}), [today]: 'better' } }
}
// The check-in shows from the day after the start through the day after the end, until answered that day.
export function needsCheckIn(record, today) {
  const end = timeOffEnd(record)
  return Boolean(end && today > record.from && today <= shift(end, 1) && !record.checks?.[today])
}

export const NOT_MEDICAL = 'A rule of thumb, not medical advice. Change the days as things change.'
