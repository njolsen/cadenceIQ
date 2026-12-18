// The three tiers (CIQ-156): Free, Base, Peak. Which features each includes, its prices and AI
// allowances come with CIQ-156 (FEATURES, here); this file already decides which tier a rider
// is on (CIQ-157). Pure: the browser reads the rider's grants through RLS
// (services/tierApi.js) and the server will read them with the service key (CIQ-158).

export const TIERS = [
  { key: 'free', name: 'Free', rank: 0 },
  { key: 'base', name: 'Base', rank: 1 },
  { key: 'peak', name: 'Peak', rank: 2 },
]
const TIER = Object.fromEntries(TIERS.map(t => [t.key, t]))

// Where a grant came from: a beta grant (CIQ-159), the owner, or billing (CIQ-42).
export const SOURCES = { beta: 'Beta grant', owner: 'Given by CadenceIQ', billing: 'Paid plan' }

const time = v => (v == null ? null : new Date(v).getTime())

// Is an entitlements row in force at `now` (ms)?
export function inForce(row, now) {
  const start = time(row?.starts_at), end = time(row?.ends_at)
  return Boolean(TIER[row?.tier]) && (start == null || start <= now) && (end == null || end > now)
}

// The rider's entitlements rows → the tier in force: the highest grant now; between two grants of
// the same tier, the one that lasts longer. No row, or only ended or future ones, = Free.
// → { tier, name, source (or null), endsAt (ISO or null) }
export function currentTier(rows, now = Date.now()) {
  const live = (rows ?? []).filter(r => inForce(r, now))
    .sort((a, b) => TIER[b.tier].rank - TIER[a.tier].rank || (time(b.ends_at) ?? Infinity) - (time(a.ends_at) ?? Infinity))
  const best = live[0]
  if (!best || best.tier === 'free') return { tier: 'free', name: 'Free', source: best?.source ?? null, endsAt: best?.ends_at ?? null }
  return { tier: best.tier, name: TIER[best.tier].name, source: best.source, endsAt: best.ends_at ?? null }
}

export const atLeast = (tier, wanted) => (TIER[tier]?.rank ?? 0) >= (TIER[wanted]?.rank ?? 0)

// One line for the account home: 'Beta grant until March 31, 2027' / 'Paid plan' / null (Free, no grant).
export function tierLine(t) {
  if (!t?.source) return null
  const label = SOURCES[t.source] ?? 'Granted'
  if (!t.endsAt) return label
  const until = new Date(t.endsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  return `${label} until ${until}`
}

// Beta testers (CIQ-159): every tester gets Base as a beta grant until the beta ends; the owner
// can raise a closely involved tester to Peak, or drop one to Free, in Settings → Admin → Beta testers.
// What testers keep after the beta is the owner's call (docs/tiers.md).
export const BETA = { tier: 'base', endsOn: '2027-08-31' }

// A grant's last day ('YYYY-MM-DD') → ends_at: the end of that day in UTC, so the date reads the
// same in every US timezone.
export const grantEnd = endsOn => `${endsOn}T23:59:59Z`
// ends_at → its 'YYYY-MM-DD' (for the owner's date field).
export const grantEndsOn = endsAt => (endsAt ? String(endsAt).slice(0, 10) : null)

// The owner's 'View as' (CIQ-159): for their own session only, so they can check what each tier
// sees. Kept in sessionStorage and never sent to the server: gates the server enforces (CIQ-158)
// read the real grant.
export const VIEW_AS_KEY = 'ciq_view_as'
export const VIEW_AS_CHANGED = 'ciq:view-as'

// The rider's tier with the owner's preview applied: → the tier for `viewAs`, marked preview.
export function viewedTier(t, viewAs) {
  const tier = TIER[viewAs]
  if (!tier) return t
  return { tier: tier.key, name: tier.name, source: null, endsAt: null, preview: true }
}
