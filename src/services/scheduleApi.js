import { supabase } from './supabase'

// Each day's readiness inputs: wake and bed times, schedule blocks and what the rider
// reported (stress, injury, illness). One `schedule_days` row per user per date, or localStorage when the
// app runs local-only (no Supabase keys). Only today is edited; past days are read back
// as saved, so a day's external load score can be recomputed later.
//
// App day shape: { date, wake: 'HH:MM' | null, bed: 'HH:MM' | null,
//   blocks: [{ id, type, label, start, end }], stress, injury, illness,
//   timeOff: { stress | illness | injury: { answers, days, mode, reason, from } } for the most severe
//     levels (CIQ-181, overview/timeOff.js) | null,
//   loggedAt: when the day was logged, for days before CIQ-122 (no log step since) | null,
//   readiness: what the Overview showed (readiness.js readinessSnapshot) | null,
//   choice: the option picked on the Overview (CIQ-79, see TodayOptions.jsx) | null,
//   calendar: Google Calendar sync state { ignored: [event ids], syncedAt } | null (CIQ-20) }

const LOCAL_KEY = 'ciq_schedule'
const COLUMNS = 'date, wake_time, bed_time, blocks, modifiers, logged_at, readiness, choice, calendar, ai_story'

const inDb = userId => Boolean(supabase && userId)

export const emptyDay = date => ({ date, wake: null, bed: null, blocks: [], stress: 'none', injury: 'none', illness: 'none', timeOff: null, morning: null, loggedAt: null, readiness: null, choice: null, calendar: null })

const hhmm = t => (t ? t.slice(0, 5) : null) // Postgres returns 'HH:MM:SS'

function fromRow(r) {
  return {
    date: r.date,
    wake: hhmm(r.wake_time),
    bed: hhmm(r.bed_time),
    blocks: Array.isArray(r.blocks) ? r.blocks : [],
    stress: r.modifiers?.stress ?? 'none',
    injury: r.modifiers?.injury === 'major' ? 'severe' : r.modifiers?.injury ?? 'none', // one top level since CIQ-189
    illness: r.modifiers?.illness ?? 'none',
    timeOff: r.modifiers?.timeOff ?? null,
    morning: r.modifiers?.morning ?? null, // the three-tap morning check-in (CIQ-240)
    loggedAt: r.logged_at ?? null,
    readiness: r.readiness ?? null,
    choice: r.choice ?? null,
    calendar: r.calendar ?? null,
    aiStory: r.ai_story ?? null, // the coach's wording (CIQ-71), written by the server only
  }
}

function toRow(day) {
  return {
    date: day.date,
    wake_time: day.wake,
    bed_time: day.bed,
    blocks: day.blocks,
    modifiers: { stress: day.stress, injury: day.injury, illness: day.illness ?? 'none', ...(day.timeOff ? { timeOff: day.timeOff } : {}), ...(day.morning ? { morning: day.morning } : {}) },
    logged_at: day.loggedAt,
    readiness: day.readiness ?? null,
    choice: day.choice ?? null,
    calendar: day.calendar ?? null,
  }
}

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? {} } catch { return {} }
}

export async function loadDay(userId, date) {
  if (!inDb(userId)) return { ...emptyDay(date), ...readLocal()[date] }
  const { data, error } = await supabase.from('schedule_days').select(COLUMNS).eq('date', date).maybeSingle()
  if (error) throw new Error("Couldn't load this day's schedule.")
  return data ? fromRow(data) : emptyDay(date)
}

// Every saved day from start to end (inclusive), oldest first, for the readiness journal.
export async function loadDays(userId, start, end) {
  if (!inDb(userId)) {
    return Object.values(readLocal()).filter(d => d.date >= start && d.date <= end)
      .map(d => ({ ...emptyDay(d.date), ...d })).sort((a, b) => a.date.localeCompare(b.date))
  }
  const { data, error } = await supabase.from('schedule_days').select(COLUMNS)
    .gte('date', start).lte('date', end).order('date')
  if (error) throw new Error("Couldn't load your saved days.")
  return data.map(fromRow)
}

// Saves the whole day (one row per date). Returns the day as stored.
export async function saveDay(userId, day) {
  if (!inDb(userId)) {
    const all = readLocal()
    all[day.date] = day
    localStorage.setItem(LOCAL_KEY, JSON.stringify(all))
    return day
  }
  const { data, error } = await supabase.from('schedule_days')
    .upsert(toRow(day), { onConflict: 'user_id,date' })
    .select(COLUMNS).single()
  if (error) throw new Error("Couldn't save today's schedule.")
  return fromRow(data)
}
