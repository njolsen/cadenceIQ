import { supabase } from './supabase'
import { todayIso } from '../lib/dates'
import { cleanResult } from '../lib/raceResults'
import { pickSeason } from '../sections/athlete/season/nextSeason'

// Season dates and races: the `seasons` and `races` tables for the signed-in user, or
// localStorage when the app runs local-only (no Supabase keys). Races are also the
// calendar's "event" items, so this is the one list of races every screen reads.
//
// App race shape: { id, name, date, priority: 'A Race' | 'B Race' | 'C Race', eventType,
//   distance, location, goal, url, registered, source: 'manual' | 'bikereg', externalId,
//   result: { place, field, timeS, note } | null }  (race results, CIQ-55: lib/raceResults.js)
// Season shape: { id, start, end, plan } — plan = the season plan's settings and week edits
//   (CIQ-36, seasonPlan.js); {} until the rider changes something.
// loadSeason() → { season, pastSeasons: [season], races }: the season shown (pickSeason(), CIQ-144)
//   and the ones that ended before it; races are every race, whichever season.

const LOCAL_KEY = 'ciq_season'
const LEGACY_WORKOUTS_KEY = 'ciq_user_workouts' // calendar events lived here before CIQ-8
const RACE_COLUMNS = 'id, name, date, priority, event_type, distance, location, goal, url, registered, source, external_id, result_place, result_field, result_time_s, result_note'

const SEASON_COLUMNS = 'id, start_date, end_date, plan'

const inDb = userId => Boolean(supabase && userId)
const seasonFromRow = s => ({ id: s.id, start: s.start_date, end: s.end_date, plan: s.plan ?? {} })

function priorityLetter(priority) {
  const p = String(priority ?? '').trim().charAt(0).toUpperCase()
  return ['A', 'B', 'C'].includes(p) ? p : 'C' // 'Training' and unknown values count as C races
}

function raceFromRow(r) {
  return {
    id: r.id, name: r.name, date: r.date, priority: `${r.priority} Race`,
    eventType: r.event_type ?? '', distance: r.distance ?? '', location: r.location ?? '',
    goal: r.goal ?? '', url: r.url ?? '', registered: r.registered,
    source: r.source, externalId: r.external_id ?? null,
    result: cleanResult({ place: r.result_place, field: r.result_field, timeS: r.result_time_s, note: r.result_note }),
  }
}

function raceToRow(race) {
  const row = {}
  if ('name' in race)       row.name = race.name.trim()
  if ('date' in race)       row.date = race.date
  if ('priority' in race)   row.priority = priorityLetter(race.priority)
  if ('eventType' in race)  row.event_type = race.eventType || null
  if ('distance' in race)   row.distance = race.distance || null
  if ('location' in race)   row.location = race.location || null
  if ('goal' in race)       row.goal = race.goal || null
  if ('url' in race)        row.url = race.url || null
  if ('registered' in race) row.registered = Boolean(race.registered)
  if ('source' in race)     row.source = race.source === 'bikereg' ? 'bikereg' : 'manual'
  if ('externalId' in race) row.external_id = race.externalId ?? null
  if ('result' in race) {
    const r = cleanResult(race.result)
    row.result_place = r?.place ?? null
    row.result_field = r?.field ?? null
    row.result_time_s = r?.timeS ?? null
    row.result_note = r?.note ?? null
  }
  return row
}

function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? { season: null, races: [] } }
  catch { return { season: null, races: [] } }
}
function writeLocal(data) { localStorage.setItem(LOCAL_KEY, JSON.stringify(data)) }

// Events added on the calendar before CIQ-8 sit in the workouts list; move them into races.
// They're removed from the list before saving (so a second load running at the same time
// can't save them again) and put back if the save fails.
function takeLegacyEvents() {
  let all
  try { all = JSON.parse(localStorage.getItem(LEGACY_WORKOUTS_KEY) ?? '{}') } catch { return { events: [], restore() {} } }
  const events = []
  for (const [date, items] of Object.entries(all)) {
    for (const w of items ?? []) {
      if (w.type === 'event' && w.name) events.push({ name: w.name, date, priority: w.priority, eventType: w.eventType, location: w.location })
    }
  }
  if (events.length) {
    const kept = Object.fromEntries(Object.entries(all).map(([d, items]) => [d, (items ?? []).filter(w => w.type !== 'event')]))
    localStorage.setItem(LEGACY_WORKOUTS_KEY, JSON.stringify(kept))
  }
  return { events, restore: () => localStorage.setItem(LEGACY_WORKOUTS_KEY, JSON.stringify(all)) }
}

export async function loadSeason(userId) {
  const legacy = takeLegacyEvents()
  if (!inDb(userId)) {
    const data = { pastSeasons: [], ...readLocal() }
    if (legacy.events.length) {
      data.races = [...data.races, ...legacy.events.map(r => raceFromRow({ ...raceToRow({ registered: false, source: 'manual', ...r }), id: crypto.randomUUID() }))]
      writeLocal(data)
    }
    return data
  }
  if (legacy.events.length) {
    const { error } = await supabase.from('races').insert(legacy.events.map(r => raceToRow({ registered: false, source: 'manual', ...r })))
    if (error) {
      legacy.restore()
      throw new Error('Could not move your calendar events into races')
    }
  }
  const [seasons, races] = await Promise.all([
    supabase.from('seasons').select(SEASON_COLUMNS).order('end_date', { ascending: false }),
    supabase.from('races').select(RACE_COLUMNS).order('date'),
  ])
  if (seasons.error || races.error) throw new Error('Could not load your season and races')
  const { shown, past } = pickSeason(seasons.data.map(seasonFromRow), todayIso())
  return { season: shown, pastSeasons: past, races: races.data.map(raceFromRow) }
}

// Creates the season the first time, then updates its dates. → { id, start, end, plan }
export async function saveSeasonDates(userId, season, { start, end }) {
  if (!inDb(userId)) {
    const data = readLocal()
    data.season = { id: season?.id ?? crypto.randomUUID(), start, end, plan: season?.plan ?? {} }
    writeLocal(data)
    return data.season
  }
  const row = { start_date: start, end_date: end }
  const query = season?.id
    ? supabase.from('seasons').update(row).eq('id', season.id)
    : supabase.from('seasons').insert(row)
  const { data, error } = await query.select(SEASON_COLUMNS).single()
  if (error) throw new Error('Could not save your season dates')
  return seasonFromRow(data)
}

// Starts the next season (CIQ-144): a new row, so the old season and its races stay as they
// were. → the new season
export async function startNextSeason(userId, { start, end, plan }) {
  if (!inDb(userId)) {
    const data = readLocal()
    const season = { id: crypto.randomUUID(), start, end, plan }
    writeLocal({ ...data, pastSeasons: [...(data.pastSeasons ?? []), ...(data.season ? [data.season] : [])], season })
    return season
  }
  const { data, error } = await supabase.from('seasons').insert({ start_date: start, end_date: end, plan })
    .select(SEASON_COLUMNS).single()
  if (error) throw new Error('Could not start your next season')
  return seasonFromRow(data)
}

// Saves the season plan's settings and week edits (CIQ-36). → the season
export async function saveSeasonPlan(userId, season, plan) {
  if (!season?.id) throw new Error('Set your season dates first')
  if (!inDb(userId)) {
    const data = readLocal()
    data.season = { ...season, plan }
    writeLocal(data)
    return data.season
  }
  const { data, error } = await supabase.from('seasons').update({ plan }).eq('id', season.id).select(SEASON_COLUMNS).single()
  if (error) throw new Error('Could not save your season plan')
  return seasonFromRow(data)
}

// → the saved race, with its id
export async function addRace(userId, race) {
  const row = raceToRow({ registered: false, source: 'manual', priority: 'B Race', ...race })
  if (!inDb(userId)) {
    const data = readLocal()
    const saved = raceFromRow({ ...row, id: crypto.randomUUID() })
    data.races = [...data.races, saved]
    writeLocal(data)
    return saved
  }
  const { data, error } = await supabase.from('races').insert(row).select(RACE_COLUMNS).single()
  if (error) throw new Error('Could not save the race')
  return raceFromRow(data)
}

// → the updated race
export async function updateRace(userId, id, patch) {
  const row = raceToRow(patch)
  if (!inDb(userId)) {
    const data = readLocal()
    let saved = null
    data.races = data.races.map(r => {
      if (r.id !== id) return r
      saved = raceFromRow({ ...raceToRow(r), ...row, id })
      return saved
    })
    writeLocal(data)
    if (!saved) throw new Error('Could not update the race')
    return saved
  }
  const { data, error } = await supabase.from('races').update(row).eq('id', id).select(RACE_COLUMNS).single()
  if (error) throw new Error('Could not update the race')
  return raceFromRow(data)
}

export async function removeRace(userId, id) {
  if (!inDb(userId)) {
    const data = readLocal()
    data.races = data.races.filter(r => r.id !== id)
    writeLocal(data)
    return
  }
  const { error } = await supabase.from('races').delete().eq('id', id)
  if (error) throw new Error('Could not remove the race')
}
