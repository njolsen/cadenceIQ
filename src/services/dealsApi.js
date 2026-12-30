import { supabase } from './supabase'
import { dealError, reportRow } from '../sections/social/deals/deals'

// Bike deals and listings (CIQ-275). Row-level security decides what comes back
// (supabase/migrations/20261226110000_deals.sql): the rider's own deals, and others' active,
// unexpired ones posted for everyone or for followers, never from a removed rider or across a block.
// Names come through deal_riders(): first name, last initial, photo. Signed-in only.

const DEAL_COLUMNS = 'id, user_id, kind, title, item_type, brand, price, was_price, url, condition, area, note, audience, status, expires_at, created_at, updated_at, removed_at, removed_reason, photos'
const num = v => (v == null ? null : Number(v))

export const dealFromRow = r => ({
  id: r.id, userId: r.user_id, kind: r.kind, title: r.title, itemType: r.item_type, brand: r.brand,
  price: num(r.price), wasPrice: num(r.was_price), url: r.url, condition: r.condition, area: r.area,
  note: r.note, audience: r.audience, status: r.status, expiresAt: r.expires_at, createdAt: r.created_at,
  removedAt: r.removed_at ?? null, removedReason: r.removed_reason ?? null, photos: r.photos ?? [],
})

function fail(message, error) {
  const err = new Error(dealError(error, message))
  err.cause = error
  return err
}

// → { deals, riders: { userId: { firstName, lastInitial, avatarUrl } } }, newest first
export async function loadDeals() {
  const { data, error } = await supabase.from('deals').select(DEAL_COLUMNS)
    .order('created_at', { ascending: false }).limit(150)
  if (error) throw fail('Couldn’t load deals', error)
  const deals = data.map(dealFromRow)
  const ids = [...new Set(deals.map(d => d.userId))]
  let riders = {}
  if (ids.length) {
    const { data: names, error: namesError } = await supabase.rpc('deal_riders', { ids })
    if (namesError) throw fail('Couldn’t load who posted them', namesError)
    riders = Object.fromEntries((names ?? []).map(n => [n.user_id, { firstName: n.first_name, lastInitial: n.last_initial, avatarUrl: n.avatar_url }]))
  }
  return { deals, riders }
}

export async function addDeal(row) {
  const { data, error } = await supabase.from('deals').insert(row).select(DEAL_COLUMNS).single()
  if (error) throw fail('Couldn’t post the deal', error)
  return dealFromRow(data)
}

export async function updateDeal(id, patch) {
  const { error } = await supabase.from('deals').update(patch).eq('id', id)
  if (error) throw fail('Couldn’t save the deal', error)
}

export const markSold = (id, sold = true) => updateDeal(id, { status: sold ? 'sold' : 'active' })
// Another 30 days from now (the database caps it there).
export const renewDeal = id => updateDeal(id, { status: 'active', expires_at: new Date(Date.now() + 30 * 86400000).toISOString() })

export async function removeDeal(id) {
  const { error } = await supabase.from('deals').delete().eq('id', id)
  if (error) throw fail('Couldn’t delete the deal', error)
}

// Reports (CIQ-277): a rider reads only their own (which deals they've reported), never who
// else did; the poster never sees them.
export async function loadMyReports() {
  const { data, error } = await supabase.from('deal_reports').select('deal_id').limit(1000)
  if (error) throw fail('Couldn’t load your reports', error)
  return new Set(data.map(r => r.deal_id))
}

export async function reportDeal(dealId, reason, note) {
  const { error } = await supabase.from('deal_reports').insert(reportRow(dealId, reason, note))
  if (error) throw fail('Couldn’t send the report', error)
}

// The owner's queue (app_admins only; the database refuses anyone else).
export async function loadReportedDeals() {
  const { data, error } = await supabase.rpc('reported_deals')
  if (error) throw fail('Couldn’t load reported deals', error)
  return (data ?? []).map(r => ({
    id: r.id, userId: r.user_id, firstName: r.first_name, lastInitial: r.last_initial, kind: r.kind, title: r.title,
    itemType: r.item_type, url: r.url, note: r.note, status: r.status, createdAt: r.created_at,
    reports: Number(r.reports), reasons: r.reasons ?? {}, notes: r.notes ?? [], held: !!r.held, photos: r.photos ?? [],
  }))
}

// action 'remove' (with the reason its poster is shown) or 'keep' (its reports so far stop counting).
export async function moderateDeal(id, action, reason) {
  const { error } = await supabase.rpc('moderate_deal', { target: id, action, reason: reason ?? null })
  if (error) throw fail(action === 'remove' ? 'Couldn’t remove the deal' : 'Couldn’t keep the deal', error)
}
