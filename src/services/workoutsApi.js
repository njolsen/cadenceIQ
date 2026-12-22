import { supabase } from './supabase'
import { apiFetch } from './apiFetch'

// Planned calendar items (bike / gym / mobility / plan; mobility = PT and stretching, CIQ-214): the `workouts` table for the signed-in user,
// or localStorage `ciq_user_workouts` when the app runs local-only (no Supabase keys).
// Races are not workouts (see seasonApi.js).
//
// App shape: { 'YYYY-MM-DD': [{ id, type: 'bike' | 'gym' | 'mobility' | 'plan', name, ...details }] }
// In the database, `structure` keeps every detail field as-is, so an item round-trips
// unchanged; duration_min and tss are copied out of it for queries. A session from a training
// plan (CIQ-85) carries planId and keySession, kept in their own columns (plan_id, key_session).

const LOCAL_KEY = 'ciq_user_workouts'
const COLUMNS = 'id, date, kind, name, structure, plan_id, key_session'
const KINDS = ['bike', 'gym', 'mobility', 'plan']
const DEFAULT_NAME = { bike: 'Bike Workout', gym: 'Gym / Strength', mobility: 'PT and mobility', plan: 'Plan', rest: 'Rest day' }

const inDb = userId => Boolean(supabase && userId)

// An item → a workouts row (also used for plan sessions, plansApi.js).
export function workoutRow(date, item) {
  const { id: _id, type, name, planId, keySession, ...structure } = item
  const minutes = Number(structure.totalMin ?? structure.duration)
  const tss = Number(structure.tss)
  return {
    date,
    kind: type,
    name: (name ?? '').trim() || DEFAULT_NAME[type],
    duration_min: Number.isFinite(minutes) ? Math.round(minutes) : null,
    tss: Number.isFinite(tss) ? tss : null,
    structure,
    plan_id: planId ?? null,
    key_session: Boolean(keySession),
  }
}

export function fromRow(r) {
  const item = { id: r.id, type: r.kind, name: r.name, ...(r.structure ?? {}) }
  if (r.plan_id) item.planId = r.plan_id
  if (r.key_session) item.keySession = true
  return item
}

function groupByDate(rows) {
  const out = {}
  for (const r of rows) (out[r.date] ??= []).push(fromRow(r))
  return out
}

// Same date, kind, name and details = the same item, whatever its id.
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`
  return JSON.stringify(value)
}
function signature(date, item) {
  const { id: _id, ...rest } = item
  return `${date}|${stable({ ...rest, name: (rest.name ?? '').trim() || DEFAULT_NAME[rest.type] })}`
}

export function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') } catch { return {} }
}
export function writeLocal(all) { localStorage.setItem(LOCAL_KEY, JSON.stringify(all)) }

// The old Mac version's data/user-workouts.json, read through the local API. null when the
// API can't be reached (try again next load); {} when there is no file.
async function readLegacyFile() {
  try {
    const r = await apiFetch('/api/legacy/user-workouts')
    return r.ok ? await r.json() : null
  } catch { return null }
}
function markLegacyFileImported() {
  return apiFetch('/api/legacy/user-workouts/imported', { method: 'POST' }).catch(() => {})
}

// Splits a { date: [items] } map into workouts to keep and race events (seasonApi's job).
function split(all) {
  const workouts = [], events = []
  for (const [date, items] of Object.entries(all ?? {})) {
    for (const w of items ?? []) {
      if (KINDS.includes(w.type)) workouts.push({ date, item: w })
      else if (w.type === 'event' && w.name) events.push({ date, name: w.name, priority: w.priority, eventType: w.eventType, location: w.location })
    }
  }
  return { workouts, events }
}

// Keeps the first of each duplicate, skipping anything already in `existing`.
function newOnly(candidates, existing) {
  const seen = new Set(existing.map(({ date, item }) => signature(date, item)))
  return candidates.filter(({ date, item }) => {
    const sig = signature(date, item)
    if (seen.has(sig)) return false
    seen.add(sig)
    return true
  })
}

const loading = new Map() // userId → the load in progress, so two loads at once don't import twice

// → { workouts, legacyEvents }. legacyEvents are race events found in the old file, for the
// caller to add to races if they aren't there already.
export function loadWorkouts(userId) {
  const key = userId ?? 'local'
  if (!loading.has(key)) loading.set(key, load(userId).finally(() => loading.delete(key)))
  return loading.get(key)
}

async function load(userId) {
  const file = await readLegacyFile()
  const fromFile = split(file)

  if (!inDb(userId)) {
    const all = readLocal()
    const current = split(all).workouts
    for (const { date, item } of newOnly(fromFile.workouts, current)) {
      (all[date] ??= []).push({ ...item, id: item.id ?? crypto.randomUUID() })
    }
    writeLocal(all)
    if (file && Object.keys(file).length) await markLegacyFileImported()
    const workouts = {}
    for (const { date, item } of split(all).workouts) (workouts[date] ??= []).push(item)
    return { workouts, legacyEvents: fromFile.events }
  }

  // Signed in: this browser's old workouts and the old file both go to the database, once.
  const localAll = readLocal()
  const fromBrowser = split(localAll).workouts
  // Taken out of localStorage before saving, so a second tab can't save them too (anything
  // that isn't a workout stays). Put back if the save fails.
  if (fromBrowser.length) {
    writeLocal(Object.fromEntries(Object.entries(localAll).map(([d, items]) => [d, (items ?? []).filter(w => !KINDS.includes(w.type))])))
  }

  const { data: rows, error } = await supabase.from('workouts').select(COLUMNS).order('date')
  if (error) {
    if (fromBrowser.length) writeLocal(localAll)
    throw new Error('Could not load your workouts')
  }
  const existing = rows.map(r => ({ date: r.date, item: fromRow(r) }))
  const toSave = newOnly([...fromBrowser, ...fromFile.workouts], existing)
  let saved = []
  if (toSave.length) {
    const ins = await supabase.from('workouts').insert(toSave.map(({ date, item }) => workoutRow(date, item))).select(COLUMNS)
    if (ins.error) {
      if (fromBrowser.length) writeLocal(localAll)
      throw new Error('Could not move your existing workouts to your account')
    }
    saved = ins.data
  }
  if (file && Object.keys(file).length) await markLegacyFileImported()
  return { workouts: groupByDate([...rows, ...saved]), legacyEvents: fromFile.events }
}

// → the saved item, with its id
export async function addWorkout(userId, date, item) {
  if (!inDb(userId)) {
    const all = readLocal()
    const saved = { ...item, id: crypto.randomUUID() }
    ;(all[date] ??= []).push(saved)
    writeLocal(all)
    return saved
  }
  const { data, error } = await supabase.from('workouts').insert(workoutRow(date, item)).select(COLUMNS).single()
  if (error) throw new Error('Could not save the workout')
  return fromRow(data)
}

// Moves an item to `date` as well, if it changed. → the saved item
export async function updateWorkout(userId, date, item) {
  if (!inDb(userId)) {
    const all = readLocal()
    for (const d of Object.keys(all)) all[d] = all[d].filter(w => w.id !== item.id)
    ;(all[date] ??= []).push(item)
    writeLocal(all)
    return item
  }
  const { data, error } = await supabase.from('workouts').update(workoutRow(date, item)).eq('id', item.id).select(COLUMNS).single()
  if (error) throw new Error('Could not save the workout')
  return fromRow(data)
}

export async function removeWorkout(userId, id) {
  if (!inDb(userId)) {
    const all = readLocal()
    for (const d of Object.keys(all)) all[d] = all[d].filter(w => w.id !== id)
    writeLocal(all)
    return
  }
  const { error } = await supabase.from('workouts').delete().eq('id', id)
  if (error) throw new Error('Could not delete the workout')
}

// Several at once (Clear week, CIQ-223): one delete, so it's all of them or none.
export async function removeWorkouts(userId, ids) {
  if (!ids.length) return
  if (!inDb(userId)) {
    const all = readLocal()
    for (const d of Object.keys(all)) all[d] = all[d].filter(w => !ids.includes(w.id))
    writeLocal(all)
    return
  }
  const { error } = await supabase.from('workouts').delete().in('id', ids)
  if (error) throw new Error('Could not clear the week')
}
