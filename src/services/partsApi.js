import { supabase } from './supabase'
import { safeLink } from '../lib/links'

// Parts inventory and bike builds (CIQ-54): the `parts` and `bike_builds` tables for the
// signed-in rider, or localStorage when the app runs local-only (no Supabase keys).
//
// App shapes:
//   part:  { id, name, type, brand, status: 'owned' | 'wishlist', price (dollars | null),
//            condition, note, buildId, buildSlot,   (buildSlot only counts with buildId)
//            url (an https link | null), fromDeal: 'link' | 'listing' | null (CIQ-276) }
//   A wishlist bike is a part of type 'Bike' (BIKE_TYPE), always on the wishlist, never in a build.
//   build: { id, name, bikeType, budget (dollars | null), slots: [slot names in order] }
// loadParts → { parts, builds }. Every save resolves with the saved row, or throws.

const LOCAL_KEY = 'ciq_parts'
const PART_COLUMNS = 'id, name, type, brand, status, price, condition, note, build_id, build_slot, url, from_deal'
const BUILD_COLUMNS = 'id, name, bike_type, budget, slots'

const inDb = userId => Boolean(supabase && userId)
const num = v => (v == null || v === '' ? null : Number(v))

const partFromRow = r => ({
  id: r.id, name: r.name, type: r.type, brand: r.brand ?? '', status: r.status, price: num(r.price),
  condition: r.condition ?? '', note: r.note ?? '',
  buildId: r.build_id ?? null, buildSlot: r.build_id ? r.build_slot : null,
  url: r.url ?? null, fromDeal: r.from_deal ?? null,
})
function partToRow(p) {
  const row = {}
  if ('name' in p)      row.name = p.name.trim()
  if ('type' in p)      row.type = p.type
  if ('brand' in p)     row.brand = p.brand?.trim() || null
  if ('status' in p)    row.status = p.status
  if ('price' in p)     row.price = num(p.price)
  if ('condition' in p) row.condition = p.condition?.trim() || null
  if ('note' in p)      row.note = p.note?.trim() || null
  if ('url' in p)       row.url = safeLink(p.url)?.href ?? null
  if ('fromDeal' in p)  row.from_deal = p.fromDeal ?? null
  if ('buildId' in p) { row.build_id = p.buildId ?? null; row.build_slot = p.buildId ? p.buildSlot : null }
  return row
}

const buildFromRow = r => ({ id: r.id, name: r.name, bikeType: r.bike_type, budget: num(r.budget), slots: r.slots ?? [] })
function buildToRow(b) {
  const row = {}
  if ('name' in b)     row.name = b.name.trim()
  if ('bikeType' in b) row.bike_type = b.bikeType
  if ('budget' in b)   row.budget = num(b.budget)
  if ('slots' in b)    row.slots = b.slots
  return row
}

// ── local-only storage: the same rows, keyed like the database ──
function readLocal() {
  try { return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? { parts: [], builds: [] } }
  catch { return { parts: [], builds: [] } }
}
function editLocal(fn) {
  const data = readLocal()
  const result = fn(data)
  localStorage.setItem(LOCAL_KEY, JSON.stringify(data))
  return result
}
const newId = () => crypto.randomUUID()
function fail(what) { throw new Error(`Couldn't ${what}`) }

export async function loadParts(userId) {
  if (!inDb(userId)) {
    const { parts, builds } = readLocal()
    return { parts: parts.map(partFromRow), builds: builds.map(buildFromRow) }
  }
  const [p, b] = await Promise.all([
    supabase.from('parts').select(PART_COLUMNS).order('created_at'),
    supabase.from('bike_builds').select(BUILD_COLUMNS).order('created_at'),
  ])
  if (p.error || b.error) fail('load your parts and builds')
  return { parts: p.data.map(partFromRow), builds: b.data.map(buildFromRow) }
}

async function insert(userId, table, key, row, columns, fromRow, what) {
  if (!inDb(userId)) return editLocal(data => { const r = { id: newId(), ...row }; data[key].push(r); return fromRow(r) })
  const { data, error } = await supabase.from(table).insert(row).select(columns).single()
  if (error) fail(what)
  return fromRow(data)
}
async function update(userId, table, key, id, row, columns, fromRow, what) {
  if (!inDb(userId)) return editLocal(data => { const r = data[key].find(x => x.id === id); Object.assign(r, row); return fromRow(r) })
  const { data, error } = await supabase.from(table).update(row).eq('id', id).select(columns).single()
  if (error) fail(what)
  return fromRow(data)
}

export const addPart = (userId, part) =>
  insert(userId, 'parts', 'parts', partToRow({ status: 'owned', ...part }), PART_COLUMNS, partFromRow, 'add the part')
export const updatePart = (userId, id, patch) =>
  update(userId, 'parts', 'parts', id, partToRow(patch), PART_COLUMNS, partFromRow, 'save the part')

export async function removePart(userId, id) {
  if (!inDb(userId)) { editLocal(data => { data.parts = data.parts.filter(p => p.id !== id) }); return }
  const { error } = await supabase.from('parts').delete().eq('id', id)
  if (error) fail('remove the part')
}

export const addBuild = (userId, build) =>
  insert(userId, 'bike_builds', 'builds', buildToRow(build), BUILD_COLUMNS, buildFromRow, 'add the build')
export const updateBuild = (userId, id, patch) =>
  update(userId, 'bike_builds', 'builds', id, buildToRow(patch), BUILD_COLUMNS, buildFromRow, 'save the build')

// Removing a build keeps its parts; they just leave the build (the database's
// "on delete set null (build_id)", done by hand in local-only mode).
export async function removeBuild(userId, id) {
  if (!inDb(userId)) {
    editLocal(data => {
      data.builds = data.builds.filter(b => b.id !== id)
      for (const p of data.parts) if (p.build_id === id) { p.build_id = null; p.build_slot = null }
    })
    return
  }
  const { error } = await supabase.from('bike_builds').delete().eq('id', id)
  if (error) fail('remove the build')
}
