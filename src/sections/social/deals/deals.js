// Bike deals (CIQ-275): a deal a rider found (a shop link) or their own bike or part for sale,
// for their friends or every signed-in CadenceIQ rider. Pure: the form's rules, the link check,
// what a card says. CadenceIQ never fetches a deal's link; it's only ever opened by the rider.
import { PART_TYPES } from '../../equipment/partsData'
import { safeLink } from '../../../lib/links'

export { safeLink }

export const ITEM_TYPES = ['Bike', ...PART_TYPES]
export const DEAL_KINDS = [
  { key: 'link', label: 'A deal I found', hint: 'A shop’s sale or a good price online, with its link.' },
  { key: 'listing', label: 'Something I’m selling', hint: 'Your own bike or part, for riders you know.' },
]
export const CONDITIONS = [
  { key: 'new', label: 'New' }, { key: 'like_new', label: 'Like new' }, { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' }, { key: 'for_parts', label: 'For parts' },
]
export const AUDIENCES = [
  { key: 'friends', label: 'My friends', hint: 'Riders you’ve accepted as friends.' },
  { key: 'everyone', label: 'Every CadenceIQ rider', hint: 'Anyone signed in to CadenceIQ. Not the open web.' },
]
export const LIMITS = { title: 120, brand: 60, area: 60, note: 1000, url: 500, price: 99999 }
// A deal leaves the list this long after it was posted or renewed (the database holds the same).
export const DEAL_DAYS = 30
// Renew shows from this many days before a deal leaves.
export const RENEW_FROM_DAYS = 7

const DAY = 86400000

// Dollars typed in → a number, '' → null, anything else → NaN.
function money(text) {
  const s = String(text ?? '').trim().replace(/^\$/, '').replace(/,/g, '')
  if (!s) return null
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN
  return Number(s)
}

export const emptyDeal = kind => ({
  kind, title: '', itemType: kind === 'listing' ? 'Bike' : 'Wheels', brand: '', price: '', wasPrice: '',
  url: '', condition: kind === 'listing' ? 'good' : '', area: '', note: '', audience: 'friends',
})

export const dealToForm = d => ({
  kind: d.kind, title: d.title, itemType: d.itemType, brand: d.brand ?? '', price: d.price ?? '',
  wasPrice: d.wasPrice ?? '', url: d.url ?? '', condition: d.condition ?? '', area: d.area ?? '',
  note: d.note ?? '', audience: d.audience,
})

// The form → { row } (database columns) or { error } (what to fix, in words).
export function dealRow(form) {
  const kind = form.kind
  if (!DEAL_KINDS.some(k => k.key === kind)) return { error: 'Pick what kind of deal it is.' }
  const title = form.title.trim()
  if (!title) return { error: 'Give it a title.' }
  if (title.length > LIMITS.title) return { error: `Keep the title under ${LIMITS.title} characters.` }
  if (!ITEM_TYPES.includes(form.itemType)) return { error: 'Pick what it is.' }
  if (!AUDIENCES.some(a => a.key === form.audience)) return { error: 'Pick who sees it.' }
  const price = money(form.price)
  if (Number.isNaN(price) || price > LIMITS.price) return { error: 'Price is in dollars, like 450 or 89.99.' }
  const brand = form.brand.trim()
  const note = form.note.trim()
  if (brand.length > LIMITS.brand) return { error: `Keep the brand under ${LIMITS.brand} characters.` }
  if (note.length > LIMITS.note) return { error: `Keep the note under ${LIMITS.note} characters.` }
  const row = { kind, title, item_type: form.itemType, brand: brand || null, price, note: note || null, audience: form.audience }

  if (kind === 'link') {
    const link = safeLink(form.url)
    if (!link) return { error: 'Add the deal’s link. It has to start with https://.' }
    const wasPrice = money(form.wasPrice)
    if (Number.isNaN(wasPrice) || wasPrice > LIMITS.price) return { error: 'The usual price is in dollars, like 600.' }
    if (wasPrice != null && price != null && wasPrice <= price) return { error: 'The usual price should be more than the deal’s price.' }
    return { row: { ...row, url: link.href, was_price: wasPrice, condition: null, area: null } }
  }
  if (!CONDITIONS.some(c => c.key === form.condition)) return { error: 'Pick its condition.' }
  const area = form.area.trim()
  if (area.length > LIMITS.area) return { error: `Keep the area under ${LIMITS.area} characters.` }
  const link = form.url.trim() ? safeLink(form.url) : null
  if (form.url.trim() && !link) return { error: 'A link has to start with https://.' }
  return { row: { ...row, url: link?.href ?? null, was_price: null, condition: form.condition, area: area || null } }
}

// Percent off for a link with both prices, else null.
export function percentOff(deal) {
  if (deal.price == null || deal.wasPrice == null || deal.wasPrice <= deal.price) return null
  return Math.round((1 - deal.price / deal.wasPrice) * 100)
}

// Days left before it leaves the list (0 = today), never below 0.
export const daysLeft = (deal, now = Date.now()) => Math.max(0, Math.ceil((Date.parse(deal.expiresAt) - now) / DAY))
export const isExpired = (deal, now = Date.now()) => Date.parse(deal.expiresAt) <= now
export const canRenew = (deal, now = Date.now()) => deal.status === 'active' && daysLeft(deal, now) <= RENEW_FROM_DAYS

// When it was posted: '20m ago', '3h ago', '2d ago' (deals have no day headings).
export function postedAgo(at, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(at)) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

// The small line under a card's title: what, brand, condition, area.
export function dealLine(deal) {
  const condition = CONDITIONS.find(c => c.key === deal.condition)?.label
  return [deal.itemType, deal.brand, condition, deal.area].filter(Boolean).join(' · ')
}

// What the poster sees about their own deal's state.
export function ownState(deal, now = Date.now()) {
  if (deal.removedAt) return 'Removed: only you see it'
  if (deal.status === 'sold') return 'Sold: only you see it'
  if (isExpired(deal, now)) return 'Ended: only you see it. Renew to show it again'
  const n = daysLeft(deal, now)
  return n <= 1 ? 'Leaves the list today' : `Leaves the list in ${n} days`
}

export const FILTERS = [
  { key: 'all', label: 'All' }, { key: 'link', label: 'Found online' }, { key: 'listing', label: 'For sale' }, { key: 'mine', label: 'Mine' },
]

// Deals to show for a filter and an item type ('' = any), newest first; others' ended or sold
// deals never come back from the database, the rider's own always do.
export function filterDeals(deals, { filter = 'all', itemType = '' } = {}, userId) {
  return deals
    .filter(d => (filter === 'mine' ? d.userId === userId : filter === 'all' || d.kind === filter))
    .filter(d => !itemType || d.itemType === itemType)
    .filter(d => filter === 'mine' || d.userId !== userId || (d.status === 'active' && !isExpired(d) && !d.removedAt))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

// A deal as a wishlist part or bike (CIQ-276): what it is, the brand, the price, the link and
// which kind of deal it came from. Never the deal's id or who posted it, so the copy is the
// rider's own and stays if the deal goes.
export function wishlistFromDeal(deal) {
  return {
    name: deal.title.slice(0, 120), type: deal.itemType, brand: deal.brand ?? '', status: 'wishlist',
    price: deal.price ?? null, condition: deal.kind === 'listing' ? (CONDITIONS.find(c => c.key === deal.condition)?.label ?? '') : '',
    note: '', url: safeLink(deal.url)?.href ?? null, fromDeal: deal.kind,
  }
}

// Already on the wishlist: the same name and link (or both without a link).
export const onWishlist = (parts, deal) => {
  const item = wishlistFromDeal(deal)
  return parts.some(p => p.status === 'wishlist' && p.name === item.name && (p.url ?? null) === item.url)
}

// The database's refusals, as the rider should read them.
export function dealError(error, fallback) {
  if (error?.message === 'deal_limit') return error.hint ? `${error.hint}. Try again later.` : 'You’ve posted a lot today. Try again later.'
  if (error?.message === 'report_limit') return 'You’ve sent a lot of reports today. Try again tomorrow.'
  if (error?.message === 'deal_removed') return 'This deal was removed, so it can only be deleted.'
  if (error?.message === 'deal_photos') return 'Couldn’t save the photos on the listing. Try again.'
  if (error?.code === '23505') return 'You’ve already reported this one.'
  return fallback
}

// Reporting (CIQ-277). The reasons a rider picks from, also what the owner removes a deal for
// and what its poster is told.
export const REPORT_REASONS = [
  { key: 'scam', label: 'Looks like a scam' },
  { key: 'stolen', label: 'Might be stolen' },
  { key: 'spam', label: 'Spam or not a real deal' },
  { key: 'offensive', label: 'Offensive' },
  { key: 'other', label: 'Something else' },
]
export const REPORT_NOTE_MAX = 300
export const HOLD_AT = 3 // reports since the owner last looked that hide a deal until they do

export const reasonLabel = key => REPORT_REASONS.find(r => r.key === key)?.label ?? 'Something else'

// What the poster of a removed deal reads on it.
export const REMOVED_WHY = {
  scam: 'it looked like a scam', stolen: 'it might be stolen goods', spam: 'it was spam or not a real deal',
  offensive: 'it was offensive', other: 'it broke the terms for deals',
}
export function removedText(deal) {
  if (!deal?.removedAt) return null
  return `CadenceIQ removed this because ${REMOVED_WHY[deal.removedReason] ?? REMOVED_WHY.other}. No one else sees it. You can delete it; see the terms’ Deals and listings.`
}

// A report as the database takes it: a reason it knows, the note trimmed and capped.
export function reportRow(dealId, reason, note) {
  if (!REPORT_REASONS.some(r => r.key === reason)) throw new Error('Pick a reason')
  const text = (note ?? '').trim().slice(0, REPORT_NOTE_MAX)
  return { deal_id: dealId, reason, note: text || null }
}

// The owner's queue: reasons counted, most first ('Looks like a scam × 2 · Spam … × 1').
export function reasonsLine(reasons = {}) {
  return Object.entries(reasons ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, n]) => `${reasonLabel(k)} × ${n}`).join(' · ')
}

// The reason a deal is removed for: the one reported most (ties: the order above).
export function topReason(reasons = {}) {
  let best = 'other'; let n = 0
  for (const r of REPORT_REASONS) if ((reasons?.[r.key] ?? 0) > n) { best = r.key; n = reasons[r.key] }
  return best
}

// Photos on a rider's own listings (CIQ-278): up to PHOTO_MAX, only on listings (found deals
// link to the shop's own pictures). Photos holds what the form shows: { path } for one already
// saved, { file, url } for one picked (url = a local preview).
export const PHOTO_MAX = 4

export const photoCount = photos => `${photos.length} of ${PHOTO_MAX} photos`

// Adds picked files to the form's photos, up to PHOTO_MAX. → { photos, skipped }: how many didn't
// fit, so the form can say so.
export function addPicked(photos, files, preview = f => URL.createObjectURL(f)) {
  const room = Math.max(0, PHOTO_MAX - photos.length)
  const take = [...files].slice(0, room)
  return { photos: [...photos, ...take.map(file => ({ file, url: preview(file) }))], skipped: files.length - take.length }
}

// What saving the form's photos means for a listing: the saved paths it keeps (in order), the new
// files to upload and the saved paths to delete afterwards.
export function photoPlan(savedPaths = [], photos = []) {
  const keep = photos.filter(p => p.path).map(p => p.path)
  return {
    keep,
    files: photos.filter(p => p.file).map(p => p.file),
    drop: savedPaths.filter(p => !keep.includes(p)),
  }
}

export const photosChanged = (savedPaths = [], photos = []) => {
  const plan = photoPlan(savedPaths, photos)
  return plan.files.length > 0 || plan.drop.length > 0 || plan.keep.join() !== savedPaths.join()
}
