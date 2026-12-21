// Fueling while riding (CIQ-212): how many grams of carbs an hour this ride needs, when to take
// them and whether the rider is keeping up. Pure, no React; the ride view asks it each second.
// The rule follows the usual sports-nutrition guidance for endurance exercise (more carbs the
// longer and harder the ride); every number is here, and the plan's own note wins.

export const FUEL = {
  NONE_UNDER_MIN: 60,  // a ride shorter than this needs no carbs (water is enough)
  RULES: [             // by the ride's length; the first that fits. hard = IF at or above HARD_IF
    { upToMin: 90, easy: 30, hard: 45 },
    { upToMin: 150, easy: 60, hard: 60 },
    { upToMin: Infinity, easy: 75, hard: 90 },
  ],
  HARD_IF: 0.8,
  MAX_RATE: 120,       // g / h: a note or a typed number above this is a typo
  EVERY_MIN: 20,       // a reminder every 20 minutes of riding
  FIRST_MIN: 20,       // the first one 20 minutes in
  ROUND_G: 5,          // grams per reminder rounded to this
  BEHIND_G: 10,        // more than this under where you should be = behind
  AHEAD_G: 20,         // more than this over = ahead
}

// A plan's note like 'Fuel 60 g carbs an hour', '60-90g/hr', '80 grams per hour' → g / h, or null.
// A range counts as its middle.
export function rateFromNotes(text) {
  if (typeof text !== 'string') return null
  const m = text.match(/(\d{2,3})(?:\s*(?:-|–|to)\s*(\d{2,3}))?\s*g(?:rams?)?\b[^.\n]{0,24}?(?:\/|per|an|a|each)\s*(?:h\b|hr\b|hrs\b|hour)/i)
  if (!m) return null
  const a = Number(m[1]), b = m[2] ? Number(m[2]) : a
  const rate = Math.round((a + b) / 2)
  return rate > 0 && rate <= FUEL.MAX_RATE ? rate : null
}

// The workout's intensity factor from its steps ({ dur seconds, v share of FTP }): the square root
// of the time-weighted v², close to NP / FTP for steady blocks.
export function stepsIntensity(steps) {
  const total = (steps ?? []).reduce((s, x) => s + x.dur, 0)
  if (!total) return 0
  return Math.sqrt(steps.reduce((s, x) => s + x.dur * x.v * x.v, 0) / total)
}

// → { rate (g / h), source: 'plan' | 'rule' | 'none', reason } for a workout ({ notes }) of
// `lengthS` seconds made of `steps`.
export function fuelPlan(workout, steps, lengthS) {
  const fromPlan = rateFromNotes(workout?.notes)
  if (fromPlan) return { rate: fromPlan, source: 'plan', reason: 'From your plan\'s note' }
  const min = lengthS / 60
  if (min < FUEL.NONE_UNDER_MIN) return { rate: 0, source: 'none', reason: `Under ${FUEL.NONE_UNDER_MIN} minutes: water is enough` }
  const hard = stepsIntensity(steps) >= FUEL.HARD_IF
  const rule = FUEL.RULES.find(r => min <= r.upToMin)
  const rate = hard ? rule.hard : rule.easy
  const hours = Math.round(min / 6) / 10
  return { rate, source: 'rule', reason: `${hours} h${hard ? ', hard' : ''}: about ${rate} g an hour` }
}

// A typed rate → whole grams an hour within 0–MAX_RATE, else null.
export function cleanRate(v) {
  if (v === '' || v == null) return null
  const n = Math.round(Number(v))
  return Number.isFinite(n) && n >= 0 && n <= FUEL.MAX_RATE ? n : null
}

// Grams to take at each reminder.
export const perReminder = rate => Math.max(FUEL.ROUND_G, Math.round(rate * FUEL.EVERY_MIN / 60 / FUEL.ROUND_G) * FUEL.ROUND_G)

// How many reminders are due by t seconds of riding (0 before the first).
export function remindersDue(t, rate) {
  if (!(rate > 0)) return 0
  const first = FUEL.FIRST_MIN * 60
  return t < first ? 0 : Math.floor((t - first) / (FUEL.EVERY_MIN * 60)) + 1
}

// Seconds until the next reminder.
export function nextReminderIn(t, rate) {
  if (!(rate > 0)) return null
  const first = FUEL.FIRST_MIN * 60
  return first + remindersDue(t, rate) * FUEL.EVERY_MIN * 60 - t
}

// Where the rider should be by t seconds (g), rounded down.
export const shouldHave = (t, rate) => Math.floor((rate > 0 ? rate : 0) * t / 3600)

// 'ahead' | 'on track' | 'behind', or null before the first reminder.
export function fuelStatus(eaten, t, rate) {
  if (!(rate > 0) || remindersDue(t, rate) === 0) return null
  return gapStatus(eaten - shouldHave(t, rate))
}

// Eaten minus where you should be → 'ahead' | 'on track' | 'behind'.
export function gapStatus(gap) {
  if (gap < -FUEL.BEHIND_G) return 'behind'
  if (gap > FUEL.AHEAD_G) return 'ahead'
  return 'on track'
}

// The ride's fuel for the summary and the saved ride: { rate, eaten, target } (target = what the
// time ridden called for).
export const fuelTotals = (fuel, t) => ({ rate: fuel.rate, eaten: fuel.eaten, target: shouldHave(t, fuel.rate) })

// Fueling from the rider's lab test (CIQ-217): with LT1 / LT2 switched on in My Lab, the carbs
// follow how hard the rider actually rides against them, second by second. Below LT1 the body
// burns mostly fat, between LT1 and LT2 carbs take over, above LT2 almost all of it is carbs, so
// each band has its own g an hour; the target by now is the sum of the seconds in each band.
export const LAB_FUEL = {
  below: 30,    // g / h below LT1
  between: 60,  // g / h between LT1 and LT2
  above: 90,    // g / h at or above LT2
}
export const DOMAIN_LABEL = { below: 'below LT1', between: 'between LT1 and LT2', above: 'above LT2' }

// Which band a moment is in: by power when the test has watts and there's a power number, else by
// heart rate. thr = rideThresholds() ({ lt1: { watts, hr }, lt2 }). null when it can't be told.
export function domainOf({ power = null, hr = null } = {}, thr) {
  if (!thr) return null
  const by = (v, lt1, lt2) => (lt1 && v < lt1 ? 'below' : lt2 && v >= lt2 ? 'above' : 'between')
  const w1 = thr.lt1?.watts, w2 = thr.lt2?.watts
  if (Number.isFinite(power) && power > 0 && (w1 || w2)) return by(power, w1, w2)
  const h1 = thr.lt1?.hr, h2 = thr.lt2?.hr
  if (Number.isFinite(hr) && hr > 0 && (h1 || h2)) return by(hr, h1, h2)
  return null
}

// One more second in a band → new { below, between, above } seconds (unchanged without a band).
export function addDomainSecond(secs, domain) {
  const next = { below: 0, between: 0, above: 0, ...secs }
  if (domain) next[domain] += 1
  return next
}

// Grams the time in each band calls for, rounded down.
export const labShouldHave = secs => Math.floor(Object.keys(LAB_FUEL).reduce((g, d) => g + (secs?.[d] ?? 0) * LAB_FUEL[d], 0) / 3600)

// Before the ride: the workout's steps ({ dur s, v share of FTP }) against the test → the average
// g an hour it should call for, or null without FTP or watts on the test (then the rule's number
// stands in until the ride's own power decides). Under FUEL.NONE_UNDER_MIN: none, as for the rule.
export function labFuelPlan(steps, ftp, thr, lengthS) {
  if (!thr) return null
  const min = lengthS / 60
  if (min < FUEL.NONE_UNDER_MIN) return { rate: 0, source: 'none', reason: `Under ${FUEL.NONE_UNDER_MIN} minutes: water is enough` }
  if (!(ftp > 0) || !(thr.lt1?.watts || thr.lt2?.watts)) return null
  const secs = { below: 0, between: 0, above: 0 }
  for (const s of steps ?? []) secs[domainOf({ power: s.v * ftp }, thr)] += s.dur
  const total = secs.below + secs.between + secs.above
  if (!total) return null
  const grams = Object.keys(LAB_FUEL).reduce((g, d) => g + secs[d] * LAB_FUEL[d], 0)
  const rate = Math.round(grams / total / FUEL.ROUND_G) * FUEL.ROUND_G
  return { rate, source: 'lab', reason: `From your lab test: about ${rate} g an hour for this workout, following how you ride` }
}

// The time in each band so far, in words: '32 min below LT1 · 14 min between LT1 and LT2'.
export function domainWhy(secs) {
  return Object.keys(LAB_FUEL)
    .filter(d => (secs?.[d] ?? 0) >= 60)
    .map(d => `${Math.round(secs[d] / 60)} min ${DOMAIN_LABEL[d]}`)
    .join(' · ')
}

// What to take at a reminder when fueling follows the lab test: what the ride has called for and
// not been eaten yet, rounded, at least FUEL.ROUND_G and at most two reminders' worth above LT2.
export function labReminderGrams(secs, eaten) {
  const owed = labShouldHave(secs) - eaten
  const most = 2 * perReminder(LAB_FUEL.above)
  return Math.min(most, Math.max(FUEL.ROUND_G, Math.round(owed / FUEL.ROUND_G) * FUEL.ROUND_G))
}
