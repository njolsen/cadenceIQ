import { PLAN_DAYS } from '../../../../lib/planFormat'
import { addDays, mondayOf } from './planRead'

// An uploaded plan's big inputs, adjusted before anything is added (CIQ-219): its name, the
// days it rides on (one the rider can't ride becomes a rest day, CIQ-221), which off-bike
// sessions come along, its phases and its weekly TSS targets. The draft from readPlan() (and the rider's session edits) is never
// changed: adjustDraft() lays the settings over it, so any setting can be put back.

// settings: { name (null = the file's), restDays: [weekday] (0 = Mon: ride days the rider can't
//   ride), skip: ['gym' | 'mobility'], phases: [{ name, startWeek, endWeek, focus }] | null (the
//   file's), targets: { week: tss | null } }
export const NO_SETTINGS = { name: null, restDays: [], skip: [], phases: null, targets: {} }

const OFF_BIKE = ['gym', 'mobility']
// What a rest day clears: rides and strength. Mobility stays (it suits a rest day).
const CLEARED = ['bike', 'gym']
const pad = n => String(n).padStart(2, '0')
const weekday = iso => (new Date(`${iso}T12:00:00`).getDay() + 6) % 7
const dayOf = s => (s.date ? weekday(s.date) : s.day)

// The weekdays the file puts rides on, Monday first.
export function rideDays(draft) {
  return [...new Set(draft.sessions.filter(s => s.item.type === 'bike').map(dayOf).filter(d => d != null))].sort((a, b) => a - b)
}

// A plan that rides every day starts with one rest day (CIQ-222): the day with the least
// riding over the plan (ties: the earlier day). Any other plan starts as it is.
export function defaultRestDays(draft) {
  const days = rideDays(draft)
  if (days.length < 7) return []
  const minutes = [0, 0, 0, 0, 0, 0, 0]
  for (const s of draft.sessions) if (s.item.type === 'bike' && dayOf(s) != null) minutes[dayOf(s)] += Number(s.minutes ?? s.item.totalMin) || 0
  return [minutes.indexOf(Math.min(...minutes))]
}

// The settings a newly read plan starts from.
export const defaultSettings = draft => ({ ...NO_SETTINGS, restDays: draft ? defaultRestDays(draft) : [] })

// The sessions a rest day clears: rides and strength on one of the rest days.
const restCleared = (s, restDays) => CLEARED.includes(s.item.type) && restDays.includes(dayOf(s))

// Off-bike sessions in the file by kind: { gym: 12, mobility: 8 }.
export function offBikeCounts(draft) {
  const out = {}
  for (const s of draft.sessions) if (OFF_BIKE.includes(s.item.type)) out[s.item.type] = (out[s.item.type] ?? 0) + 1
  return out
}

// Phases as typed → { phases, error }. Weeks are whole numbers inside the plan, start ≤ end,
// and phases don't overlap; an empty name reads 'Phase'.
export function cleanPhases(phases, weeksCount) {
  const out = []
  for (const p of phases) {
    const startWeek = Number(p.startWeek), endWeek = Number(p.endWeek)
    const name = String(p.name ?? '').trim().slice(0, 60) || 'Phase'
    if (![startWeek, endWeek].every(Number.isInteger) || startWeek < 1 || endWeek > weeksCount || startWeek > endWeek) {
      return { phases: null, error: `${name}: weeks must run from 1 to ${weeksCount}, first week before last.` }
    }
    out.push({ ...p, name, startWeek, endWeek })
  }
  out.sort((a, b) => a.startWeek - b.startWeek)
  for (let i = 1; i < out.length; i++) {
    if (out[i].startWeek <= out[i - 1].endWeek) return { phases: null, error: `${out[i - 1].name} and ${out[i].name} share week ${out[i].startWeek}.` }
  }
  return { phases: out, error: null }
}

// A week's target as typed → a number, null (no target) or undefined (not a number: ignored).
export function cleanTarget(v) {
  if (v === '' || v == null) return null
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= 0 && n <= 3000 ? n : undefined
}

// The draft with the settings laid over it: rest days clear their rides and strength (placePlan()
// then puts a Rest day on every plan day left without a ride or strength session).
export function adjustDraft(draft, settings = NO_SETTINGS) {
  const { name, restDays = [], skip = [], phases, targets = {} } = settings
  const sessions = draft.sessions.filter(s => !skip.includes(s.item.type) && !restCleared(s, restDays))
  const weeks = draft.weeks.map(w => (w.week in targets ? { ...w, tssTarget: targets[w.week] } : w))
  for (const [week, tss] of Object.entries(targets)) {
    if (tss != null && !weeks.some(w => w.week === Number(week))) weeks.push({ week: Number(week), tssTarget: tss, note: null })
  }
  weeks.sort((a, b) => a.week - b.week)
  return {
    ...draft,
    name: name?.trim() ? name.trim().slice(0, 120) : draft.name,
    sessions,
    restDays: [...restDays].sort((a, b) => a - b),
    phases: phases ?? draft.phases,
    weeks: weeks.filter(w => w.tssTarget != null || w.note),
  }
}

// The start date that puts the goal event in the plan's last week, or null for a dated plan.
export function startForRace(draft, raceDate) {
  if (draft.allDated || !raceDate) return null
  return addDays(mondayOf(raceDate), -(draft.weeksCount - 1) * 7)
}

// Which plan week a date falls in from a start date: 0 before, > weeksCount after.
export function weekOfDate(startDate, iso) {
  const days = Math.round((new Date(`${iso}T12:00:00`) - new Date(`${mondayOf(startDate)}T12:00:00`)) / 86400000)
  return days < 0 ? 0 : Math.floor(days / 7) + 1
}

// Sessions the rest days clear, before strength / mobility are left out.
export function restClearedCount(draft, restDays = []) {
  return draft.sessions.filter(s => restCleared(s, restDays)).length
}

// 'Mon, Thu and Sat'.
export function dayList(days) {
  const names = days.map(d => PLAN_DAYS[d])
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? ''
}

// What changed, for the line above Add: ['Thu rest days: 8 sessions left out', '12 strength sessions left out', …].
export function settingsSummary(draft, settings) {
  const out = []
  const rest = settings.restDays ?? []
  if (rest.length) {
    const n = restClearedCount(draft, rest)
    out.push(`${dayList(rest)} rest day${rest.length === 1 ? '' : 's'}: ${n} session${n === 1 ? '' : 's'} left out`)
  }
  const counts = offBikeCounts({ ...draft, sessions: draft.sessions.filter(s => !restCleared(s, rest)) })
  for (const k of settings.skip ?? []) if (counts[k]) out.push(`${counts[k]} ${k === 'gym' ? 'strength' : 'mobility'} session${counts[k] === 1 ? '' : 's'} left out`)
  if (settings.phases) out.push('phases changed')
  const changed = Object.keys(settings.targets ?? {}).length
  if (changed) out.push(`${changed} week target${changed === 1 ? '' : 's'} changed`)
  return out
}

export const shortDay = iso => {
  const d = new Date(`${iso}T12:00:00`)
  return `${PLAN_DAYS[weekday(iso)]} ${d.toLocaleDateString(undefined, { month: 'short' })} ${pad(d.getDate()).replace(/^0/, '')}`
}
