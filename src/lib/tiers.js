// The three tiers (CIQ-156): Free, Base, Peak. What each includes (FEATURES), costs (PRICES) and
// may ask of the AI (the limits on the AI features) is written here once, and nowhere else: the
// gate (CIQ-158), the AI allowances (CIQ-160), the comparison (CIQ-161) and docs/tiers.md follow
// it. This file also decides which tier a rider is on (CIQ-157). Pure: the browser reads the
// rider's grants through RLS (services/tierApi.js) and the server will read them with the service
// key (CIQ-158).

export const TIERS = [
  { key: 'free', name: 'Free', rank: 0, tagline: 'Train on your own.' },
  { key: 'base', name: 'Base', rank: 1, tagline: 'Your coach every morning.' },
  { key: 'peak', name: 'Peak', rank: 2, tagline: 'Coached for race season.' },
]
const TIER = Object.fromEntries(TIERS.map(t => [t.key, t]))

// Where a grant came from: a beta grant (CIQ-159), the owner, or billing (CIQ-42).
// `thanks` = the year of Base after the beta (CIQ-197).
export const SOURCES = { beta: 'Beta grant', thanks: 'Thank-you year for beta testers', owner: 'Given by CadenceIQ', billing: 'Paid plan' }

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
// After the beta, every tester gets a thank-you year of Base (the owner's decision of 2026-12-19,
// CIQ-197): a second grant, source `thanks`, from the moment the beta ends.
export const BETA = { tier: 'base', endsOn: '2027-08-31', thanks: { tier: 'base', endsOn: '2028-08-31' } }

// A grant's last day ('YYYY-MM-DD') → ends_at: the end of that day in UTC, so the date reads the
// same in every US timezone.
export const grantEnd = endsOn => `${endsOn}T23:59:59Z`

// Is the beta still on at `now` (ms)? Grants are only given during it.
export const betaOn = (now = Date.now()) => now < Date.parse(grantEnd(BETA.endsOn))

// A tester's two grants (CIQ-159, CIQ-197): Base until the beta ends, then the thank-you year,
// starting the second the beta grant ends so there's no gap. → entitlements rows.
export function betaGrants(userId) {
  const betaEnd = grantEnd(BETA.endsOn)
  return [
    { user_id: userId, tier: BETA.tier, source: 'beta', ends_at: betaEnd },
    { user_id: userId, tier: BETA.thanks.tier, source: 'thanks', starts_at: betaEnd, ends_at: grantEnd(BETA.thanks.endsOn) },
  ]
}

// The next grant that starts after `now` (the thank-you year during the beta), or null.
// → { tier, name, source, startsAt, endsAt }
export function upcomingGrant(rows, now = Date.now()) {
  const next = (rows ?? []).filter(r => TIER[r.tier] && r.tier !== 'free' && time(r.starts_at) > now && (time(r.ends_at) ?? Infinity) > time(r.starts_at))
    .sort((a, b) => time(a.starts_at) - time(b.starts_at))[0]
  if (!next) return null
  return { tier: next.tier, name: TIER[next.tier].name, source: next.source, startsAt: next.starts_at, endsAt: next.ends_at ?? null }
}

// 'Then Base: thank-you year for beta testers, until August 31, 2028' (the account home).
export function upcomingLine(next) {
  if (!next) return null
  const what = SOURCES[next.source] ? `: ${SOURCES[next.source].charAt(0).toLowerCase()}${SOURCES[next.source].slice(1)}` : ''
  const until = next.endsAt ? `, until ${new Date(next.endsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}` : ''
  return `Then ${next.name}${what}${until}`
}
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

// ── What each tier includes (CIQ-156, the owner's decisions of 2026-12-14 and 2026-12-19) ──

// US dollars. The year is shown first: about 8 and a half months' price.
// Prices and the plan comparison are hidden from riders until the owner is ready to sell (CIQ-261):
// no Plans on the landing page, no Compare plans on the account home or behind a lock. The gate and
// the AI allowances work as before. Set to true to show them again, before going live.
export const SHOW_PRICING = false

export const PRICES = {
  free: null,
  base: { month: 12, year: 99 },
  peak: { month: 22, year: 199 },
}

// Every rider-facing feature, in the order the comparison shows them. `tier` = the lowest tier
// that has it; `limit` (when there is one) = how much each tier gets: a number, 0 = none,
// null = no limit; `per` says what the number counts; `coming` = not built yet (CIQ-161 marks it);
// `stories` = where it was built. A new feature is placed here when its story is done (CIQ-165).
export const FEATURES = [
  // Free: train on your own. Nothing here calls AI except the 3 questions.
  { key: 'readiness', name: 'Readiness score, with the formula written out', tier: 'free', stories: ['CIQ-122', 'CIQ-124'] },
  { key: 'todayChoices', name: "Today's choices and the coach's take, in CadenceIQ's own words", tier: 'free', stories: ['CIQ-83'] },
  { key: 'calendar', name: 'Training calendar and workout builder', tier: 'free', stories: ['CIQ-9'] },
  { key: 'workoutExport', name: 'Ride your workouts in Zwift or on a Garmin', tier: 'free', stories: ['CIQ-24', 'CIQ-25'] },
  // Owner 2026-12-23 (CIQ-206): no AI on a Free rider's indoor rides (server/coachData.cjs); a
  // limit on Free indoor rides may come later.
  { key: 'indoorRides', name: 'Ride indoors with your trainer, in CadenceIQ', tier: 'free', stories: ['CIQ-199', 'CIQ-200'] },
  { key: 'connections', name: 'Every connection: Garmin, Zwift, Whoop, Apple Watch, Oura, calendars, ride files and your history', tier: 'free', stories: ['CIQ-94', 'CIQ-148', 'CIQ-168', 'CIQ-170'] },
  { key: 'analytics', name: 'Analytics: load, performance, health and the journal', blurb: 'Your whole ride history in the charts, not only the last 90 days.', tier: 'free', limit: { free: 90, base: null, peak: null }, per: 'days of history', stories: ['CIQ-15', 'CIQ-19'] },
  { key: 'season', name: 'Season, races and the season plan', tier: 'free', stories: ['CIQ-8', 'CIQ-36'] },
  { key: 'planUpload', name: 'Upload your own plan', tier: 'free', stories: ['CIQ-87'] },
  { key: 'planBuilder', name: 'Build my plan: CadenceIQ builds it from your answers', tier: 'free', stories: ['CIQ-183'] },
  { key: 'planPrompt', name: 'Build my plan: a ready-made prompt for your own AI chat', tier: 'free', stories: ['CIQ-92'] },
  { key: 'timeOff', name: 'Time off: sick or injured, the plan works around it', tier: 'free', stories: ['CIQ-181', 'CIQ-182'] },
  { key: 'garage', name: 'My Garage: bikes, parts, wear and fits', blurb: 'Every bike in your garage, with its parts, wear and fits.', tier: 'free', limit: { free: 2, base: null, peak: null }, per: 'bikes', stories: ['CIQ-11', 'CIQ-54'] },
  { key: 'partsDigest', name: 'A weekly email of parts to replace', tier: 'free', stories: ['CIQ-91'] },
  { key: 'social', name: 'Social: groups, events and the group feed', tier: 'free', stories: ['CIQ-55', 'CIQ-194'] },
  { key: 'coachChat', name: 'Ask the AI coach', blurb: 'Ask the coach about your training, from your own numbers.', tier: 'free', ai: true, limit: { free: 3, base: 100, peak: 150 }, per: 'questions a month', stories: ['CIQ-72'] },
  // Base: your coach every morning.
  { key: 'aiStory', name: "The morning's call worded by the AI coach", blurb: 'The AI coach writes your morning in a short paragraph, from the same numbers the score uses.', tier: 'base', ai: true, stories: ['CIQ-71'] },
  { key: 'weeklyReview', name: 'A written review of every week', blurb: 'Every finished week, the coach writes what went well, what to watch and what next week needs.', tier: 'base', ai: true, stories: ['CIQ-74', 'CIQ-154'] },
  { key: 'aiPlans', name: 'AI reads any plan file, or builds your plan', blurb: 'Send any plan file to the AI to put it in the CadenceIQ format, or have it build a plan from your answers.', tier: 'base', ai: true, limit: { free: 0, base: 2, peak: null }, per: 'plans a season', stories: ['CIQ-88', 'CIQ-93'] },
  { key: 'coachMemory', name: 'What the coach remembers about you', blurb: "Tell the coach what to keep in mind: an old injury, the days you can't ride, how you like to train.", tier: 'base', stories: ['CIQ-73'] },
  { key: 'raceForecast', name: 'Race-day form forecast', blurb: 'Your projected form on each race morning, from the plan ahead, and what to change to arrive fresh.', tier: 'base', stories: ['CIQ-37'] },
  { key: 'targetCtl', name: 'Target fitness for your goal race, and the path to it', blurb: 'Set the fitness you want on race day and see the path there, week by week, and how steep it is.', tier: 'base', stories: ['CIQ-184'] },
  { key: 'upgradeTest', name: 'Did that upgrade make me faster? A guided test', blurb: 'A guided test on your own course that says whether a new part really made you faster.', tier: 'base', stories: ['CIQ-195'] },
  // Peak: coached for race season.
  { key: 'strongerModels', name: 'Stronger AI models for the coach and your plans', blurb: "The coach's harder questions, your weekly review and your plans on Anthropic's strongest model.", tier: 'peak', ai: true, stories: ['CIQ-160'] },
  { key: 'adaptPlan', name: 'The coach adapts your plan as the weeks go', blurb: "The coach moves and resizes your sessions as the weeks go, from how you're riding.", tier: 'peak', ai: true, stories: ['CIQ-163'], coming: true },
  { key: 'raceStrategy', name: 'Race-day strategy', blurb: 'A plan for race day: pacing, fuelling and where to spend your matches.', tier: 'peak', ai: true, stories: ['CIQ-164'], coming: true },
  { key: 'earlyAccess', name: 'Early access to new features', blurb: 'New features before everyone else.', tier: 'peak', stories: [] },
]
const FEATURE = Object.fromEntries(FEATURES.map(f => [f.key, f]))

// Does `tier` have the feature at all? A feature whose limit is 0 for the tier counts as not
// included. An unknown feature is never included.
export function includes(tier, key) {
  const f = FEATURE[key]
  if (!f || !atLeast(tier, f.tier)) return false
  return limitFor(tier, key) !== 0
}

// How much of a feature `tier` gets: a number, 0, or null (no limit). A feature without limits
// → null when included, 0 when not.
export function limitFor(tier, key) {
  const f = FEATURE[key]
  if (!f) return 0
  if (!f.limit) return atLeast(tier, f.tier) ? null : 0
  const t = TIER[tier] ? tier : 'free'
  return f.limit[t]
}

// The lowest tier a lock points to (CIQ-158): the tier that has the feature, or for a Free
// feature with a limit, the first tier that gives more of it ('More in Base').
export function unlockTier(key) {
  const f = FEATURE[key]
  if (!f) return null
  if (f.tier !== 'free') return TIER[f.tier]
  if (!f.limit) return null // every plan has all of it
  const more = TIERS.find(t => t.rank > 0 && (f.limit[t.key] == null || f.limit[t.key] > (f.limit.free ?? 0)))
  return more ?? null
}

// The feature's definition, or undefined.
export const featureOf = key => FEATURE[key]

// What the gate counts an admin as (CIQ-158): Peak, given by CadenceIQ; the server does the same
// (server/tierGate.cjs). View as previews a lower tier on top of it.
export const ADMIN_TIER = { tier: 'peak', name: 'Peak', source: 'owner', endsAt: null }

// The lowest tier that has a feature (for 'Included in Base'), or null.
export const tierFor = key => (FEATURE[key] ? TIER[FEATURE[key].tier] : null)

// ── The comparison riders see (CIQ-161): written from FEATURES and PRICES, never typed twice ──

// '$12 a month or $99 a year', or 'Free'.
export function priceLine(tier) {
  const p = PRICES[tier]
  return p ? `$${p.month} a month or $${p.year} a year` : 'Free'
}

// What one tier has of one feature, for a cell: { has, text, coming }. text: null (a plain yes or
// no), or the amount ('2 bikes', '100 questions a month', 'No limit').
export function compareCell(tier, key) {
  const f = FEATURE[key]
  if (!f) return { has: false, text: null, coming: false }
  const has = includes(tier, key)
  let text = null
  if (has && f.limit) {
    const v = limitFor(tier, key)
    text = v == null ? 'No limit' : `${v} ${f.per}`
  }
  return { has, text, coming: Boolean(f.coming) && has }
}

// A tier's card: what it adds over the tier below. → [{ key, name, text, coming }]: features
// that start at this tier, then Free features whose limit grows here ('100 questions a month').
export function tierHighlights(tier) {
  const t = TIER[tier]
  if (!t) return []
  const below = TIERS.find(x => x.rank === t.rank - 1)
  return FEATURES.flatMap(f => {
    if (f.tier === tier) return [{ key: f.key, name: f.name, text: compareCell(tier, f.key).text, coming: Boolean(f.coming) }]
    if (below && f.limit && includes(tier, f.key) && limitFor(below.key, f.key) !== limitFor(tier, f.key) && includes(below.key, f.key)) {
      return [{ key: f.key, name: f.name, text: compareCell(tier, f.key).text, coming: false }]
    }
    return []
  })
}
