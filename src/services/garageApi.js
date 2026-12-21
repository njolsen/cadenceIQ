import { supabase } from './supabase'

// Bikes, their components and bike fits: the `bikes`, `components` and `bike_fits` tables
// for the signed-in user, or localStorage when the app runs local-only (no Supabase keys).
// The screen works in miles; the database stores metres.
//
// App shapes:
//   bike:      { id, name, type, purchasedOn, miles, groupset, wheelset, retiredOn, photoPath,
//                stravaGearId (the Strava bike whose rides count on it, CIQ-22),
//                defaultOutdoor, defaultIndoor (rides without a bike count on it, CIQ-118) }
//   component: { id, bikeId, name, miles (wear already on it when installed), limit (miles | null),
//                lastReplaced (install date), installedWithBike, note }
//   fit:       { id, bikeId, fitDate, fitter, email, phone, weightKg, measurements: [{ label, value }],
//                report: { path, name } | null }  (the fitter's PDF, CIQ-64: services/fitReportsApi.js)
// loadGarage → { bikes, components: { bikeId: [...] }, fits: { bikeId: [newest first] },
//                rideRows: saved bike rides (cycling, or with a Strava bike id or a picked bike), for
//                assignRides() in lib/rideBikes.js (CIQ-118: wear, reminders, the before / after
//                comparison) and the Strava bike picker (gearRides() in garageData.js) }
// Retired components are left out; retired bikes are kept, with retiredOn set.

const LOCAL_KEY = 'ciq_garage'
const M_PER_MI = 1609.344
const BIKE_COLUMNS = 'id, name, category, purchased_on, base_distance_m, groupset, wheelset, retired_on, strava_gear_id, photo_path, default_outdoor, default_indoor'
const COMP_COLUMNS = 'id, bike_id, name, installed_on, installed_with_bike, base_distance_m, limit_m, note'
export const FIT_COLUMNS = 'id, bike_id, fit_date, fitter, fitter_email, fitter_phone, weight_kg, measurements, report_path, report_name'

const inDb = userId => Boolean(supabase && userId)
const toM = mi => Math.round((Number(mi) || 0) * M_PER_MI * 10) / 10
const toMi = m => Math.round(((Number(m) || 0) / M_PER_MI) * 100) / 100 // 2 decimals, so km typed by a metric rider round-trip (CIQ-132)

const bikeFromRow = r => ({
  id: r.id, name: r.name, type: r.category, purchasedOn: r.purchased_on ?? '',
  miles: toMi(r.base_distance_m), groupset: r.groupset ?? null, wheelset: r.wheelset ?? null,
  retiredOn: r.retired_on ?? null, stravaGearId: r.strava_gear_id ?? null, photoPath: r.photo_path ?? null,
  defaultOutdoor: r.default_outdoor === true, defaultIndoor: r.default_indoor === true,
})
function bikeToRow(b) {
  const row = {}
  if ('name' in b)        row.name = b.name.trim()
  if ('type' in b)        row.category = b.type
  if ('purchasedOn' in b) row.purchased_on = b.purchasedOn || null
  if ('miles' in b)       row.base_distance_m = toM(b.miles)
  if ('groupset' in b)    row.groupset = b.groupset ?? null
  if ('wheelset' in b)    row.wheelset = b.wheelset ?? null
  if ('retiredOn' in b)   row.retired_on = b.retiredOn ?? null
  if ('stravaGearId' in b) row.strava_gear_id = b.stravaGearId || null
  return row
}

const compFromRow = r => ({
  id: r.id, bikeId: r.bike_id, name: r.name, miles: toMi(r.base_distance_m),
  limit: r.limit_m == null ? null : toMi(r.limit_m), lastReplaced: r.installed_on ?? '',
  installedWithBike: Boolean(r.installed_with_bike), note: r.note ?? '',
})
function compToRow(c) {
  const row = {}
  if ('name' in c)         row.name = c.name.trim()
  if ('miles' in c)        row.base_distance_m = toM(c.miles)
  if ('limit' in c)        row.limit_m = c.limit == null || c.limit === '' ? null : toM(c.limit)
  if ('lastReplaced' in c) row.installed_on = c.lastReplaced || null
  if ('installedWithBike' in c) row.installed_with_bike = Boolean(c.installedWithBike)
  if ('note' in c)         row.note = c.note || null
  return row
}

export const fitFromRow = r => ({
  id: r.id, bikeId: r.bike_id, fitDate: r.fit_date, fitter: r.fitter ?? '', email: r.fitter_email ?? '',
  phone: r.fitter_phone ?? '', weightKg: r.weight_kg == null ? null : Number(r.weight_kg),
  measurements: Array.isArray(r.measurements) ? r.measurements : [],
  report: r.report_path ? { path: r.report_path, name: r.report_name || 'Fit report.pdf' } : null,
})
const fitToRow = f => ({
  fit_date: f.fitDate, fitter: f.fitter || null, fitter_email: f.email || null, fitter_phone: f.phone || null,
  weight_kg: f.weightKg ?? null,
  measurements: (f.measurements ?? []).filter(m => m.label.trim() && m.value.trim()).map(m => ({ label: m.label.trim(), value: m.value.trim() })),
})

const byNewestFit = (a, b) => b.fitDate.localeCompare(a.fitDate)
function group(rows, map) {
  const out = {}
  for (const r of rows) (out[r.bike_id] ??= []).push(map(r))
  return out
}

// ── local-only storage: the same rows, keyed like the database ──
function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? { bikes: [], components: [], fits: [] } }
  catch { return { bikes: [], components: [], fits: [] } }
}
function editLocal(fn) {
  const data = readLocal()
  const result = fn(data)
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data))
  return result
}
const newId = () => crypto.randomUUID()

function fail(what) { throw new Error(`Couldn't ${what}`) }

// Saved bike rides (cycling, or naming a Strava bike or a picked bike), in pages of 1000.
// Local-only mode has no activities table, so no rides are counted there.
export const RIDE_COLUMNS = 'source, external_id, bike_id, gear_external_id, date, start_time, distance_m, sport, sport_type, ' +
  'trainer, moving_time_s, elevation_gain_m, avg_power, normalized_power, avg_hr'
async function loadRideRows() {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('activities')
      .select(RIDE_COLUMNS)
      .or('sport.eq.cycling,gear_external_id.not.is.null,bike_id.not.is.null')
      .order('date').order('start_time').range(from, from + 999)
    if (error) fail('load the rides on your bikes')
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

// The rider's bikes alone (for a ride's bike picker, CIQ-118).
export async function loadBikes(userId) {
  if (!inDb(userId)) return readLocal().bikes.map(bikeFromRow)
  const { data, error } = await supabase.from('bikes').select(BIKE_COLUMNS).order('created_at')
  if (error) fail('load your bikes')
  return data.map(bikeFromRow)
}

export async function loadGarage(userId) {
  let bikes, comps, fits, rideRows = []
  if (!inDb(userId)) {
    ({ bikes, components: comps, fits } = readLocal())
  } else {
    const [b, c, f, g] = await Promise.all([
      supabase.from('bikes').select(BIKE_COLUMNS).order('created_at'),
      supabase.from('components').select(COMP_COLUMNS).is('retired_on', null).order('created_at'),
      supabase.from('bike_fits').select(FIT_COLUMNS),
      loadRideRows(),
    ])
    if (b.error || c.error || f.error) fail('load your garage')
    bikes = b.data; comps = c.data; fits = f.data; rideRows = g
  }
  const fitsByBike = group(fits, fitFromRow)
  for (const list of Object.values(fitsByBike)) list.sort(byNewestFit)
  return {
    bikes: bikes.map(bikeFromRow),
    components: group(comps.filter(c => !c.retired_on), compFromRow),
    fits: fitsByBike,
    rideRows,
  }
}

// Adds a bike with its starting components (and optionally a first fit). If a later step
// fails the bike is removed again, so a half-saved bike never appears.
export async function addBike(userId, bike, components = [], fit = null) {
  const bikeRow = bikeToRow(bike)
  const compRows = components.map(compToRow)
  if (!inDb(userId)) {
    return editLocal(data => {
      const b = { id: newId(), ...bikeRow, retired_on: null }
      const cs = compRows.map(c => ({ id: newId(), bike_id: b.id, ...c }))
      const fs = fit ? [{ id: newId(), bike_id: b.id, ...fitToRow(fit) }] : []
      data.bikes.push(b); data.components.push(...cs); data.fits.push(...fs)
      return { bike: bikeFromRow(b), components: cs.map(compFromRow), fits: fs.map(fitFromRow) }
    })
  }
  const { data: b, error } = await supabase.from('bikes').insert(bikeRow).select(BIKE_COLUMNS).single()
  if (error) fail('add the bike')
  const undo = async what => { await supabase.from('bikes').delete().eq('id', b.id); fail(what) }
  let cs = [], fs = []
  if (compRows.length) {
    const res = await supabase.from('components').insert(compRows.map(c => ({ ...c, bike_id: b.id }))).select(COMP_COLUMNS)
    if (res.error) await undo('add the bike')
    cs = res.data
  }
  if (fit) {
    const res = await supabase.from('bike_fits').insert({ ...fitToRow(fit), bike_id: b.id }).select(FIT_COLUMNS)
    if (res.error) await undo('add the bike')
    fs = res.data
  }
  return { bike: bikeFromRow(b), components: cs.map(compFromRow), fits: fs.map(fitFromRow) }
}

// patch: any bike fields, including retiredOn (a date to retire, null to restore)
export async function updateBike(userId, id, patch) {
  const row = bikeToRow(patch)
  if (!inDb(userId)) {
    return editLocal(data => {
      const b = data.bikes.find(x => x.id === id)
      Object.assign(b, row)
      return bikeFromRow(b)
    })
  }
  const { data, error } = await supabase.from('bikes').update(row).eq('id', id).select(BIKE_COLUMNS).single()
  if (error?.code === '23505') throw new Error('That Strava bike is already linked to another bike')
  if (error) fail('save the bike')
  return bikeFromRow(data)
}

// Makes a bike the default for outdoor or indoor rides (kind 'outdoor' | 'indoor'), or not
// (on = false). One default of each kind per rider: any other bike's is cleared first.
// → every bike that changed, as saved.
export async function setDefaultBike(userId, id, kind, on) {
  const col = kind === 'indoor' ? 'default_indoor' : 'default_outdoor'
  if (!inDb(userId)) {
    return editLocal(data => data.bikes
      .filter(b => b.id === id || (on && b[col]))
      .map(b => { b[col] = b.id === id ? on : false; return bikeFromRow(b) }))
  }
  const changed = []
  if (on) {
    const { data, error } = await supabase.from('bikes').update({ [col]: false }).eq(col, true).neq('id', id).select(BIKE_COLUMNS)
    if (error) fail('save the bike')
    changed.push(...data)
  }
  const { data, error } = await supabase.from('bikes').update({ [col]: on }).eq('id', id).select(BIKE_COLUMNS).single()
  if (error) fail('save the bike')
  return [...changed, data].map(bikeFromRow)
}

export async function addComponent(userId, bikeId, comp) {
  const row = { ...compToRow(comp), bike_id: bikeId }
  if (!inDb(userId)) {
    return editLocal(data => {
      const c = { id: newId(), ...row }
      data.components.push(c)
      return compFromRow(c)
    })
  }
  const { data, error } = await supabase.from('components').insert(row).select(COMP_COLUMNS).single()
  if (error) fail('add the component')
  return compFromRow(data)
}

// patch: name, miles, limit, lastReplaced, note
export async function updateComponent(userId, id, patch) {
  const row = compToRow(patch)
  if (!inDb(userId)) {
    return editLocal(data => {
      const c = data.components.find(x => x.id === id)
      Object.assign(c, row)
      return compFromRow(c)
    })
  }
  const { data, error } = await supabase.from('components').update(row).eq('id', id).select(COMP_COLUMNS).single()
  if (error) fail('save the component')
  return compFromRow(data)
}

// Retired components drop off the bike but stay in the database.
export async function retireComponent(userId, id, retiredOn) {
  if (!inDb(userId)) {
    editLocal(data => { data.components.find(x => x.id === id).retired_on = retiredOn })
    return
  }
  const { error } = await supabase.from('components').update({ retired_on: retiredOn }).eq('id', id)
  if (error) fail('retire the component')
}

// Saves a fit: a new row for a new fit (so earlier fits stay as history), or an update
// when fit.id is set.
export async function saveFit(userId, bikeId, fit) {
  const row = fitToRow(fit)
  if (!inDb(userId)) {
    return editLocal(data => {
      let f = fit.id && data.fits.find(x => x.id === fit.id)
      if (f) Object.assign(f, row)
      else { f = { id: newId(), bike_id: bikeId, ...row }; data.fits.push(f) }
      return fitFromRow(f)
    })
  }
  const query = fit.id
    ? supabase.from('bike_fits').update(row).eq('id', fit.id)
    : supabase.from('bike_fits').insert({ ...row, bike_id: bikeId })
  const { data, error } = await query.select(FIT_COLUMNS).single()
  if (error) fail('save the fit')
  return fitFromRow(data)
}
