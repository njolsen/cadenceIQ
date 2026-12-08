import { supabase } from './supabase'

// Each day's readiness inputs: wake and bed times, schedule blocks, modifiers and whether
// the day was logged. One `schedule_days` row per user per date, or localStorage when the
// app runs local-only (no Supabase keys). Only today is edited; past days are read back
// as saved, so a day's external load score can be recomputed later.
//
// App day shape: { date, wake: 'HH:MM' | null, bed: 'HH:MM' | null,
//   blocks: [{ id, type, label, start, end }], stress, injury, loggedAt: ISO time | null }

const LOCAL_KEY = 'ciq_schedule'
const COLUMNS = 'date, wake_time, bed_time, blocks, modifiers, logged_at'

const inDb = userId => Boolean(supabase && userId)

export const emptyDay = date => ({ date, wake: null, bed: null, blocks: [], stress: 'none', injury: 'none', loggedAt: null })

const hhmm = t => (t ? t.slice(0, 5) : null) // Postgres returns 'HH:MM:SS'

function fromRow(r) {
  return {
    date: r.date,
    wake: hhmm(r.wake_time),
    bed: hhmm(r.bed_time),
    blocks: Array.isArray(r.blocks) ? r.blocks : [],
    stress: r.modifiers?.stress ?? 'none',
    injury: r.modifiers?.injury ?? 'none',
    loggedAt: r.logged_at ?? null,
  }
}

function toRow(day) {
  return {
    date: day.date,
    wake_time: day.wake,
    bed_time: day.bed,
    blocks: day.blocks,
    modifiers: { stress: day.stress, injury: day.injury },
    logged_at: day.loggedAt,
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
