// Fueling while riding (CIQ-212, simpler since CIQ-226): how many grams of carbs an hour to suggest
// for this ride, when to take them and where the rider should be by now. The rider picks the
// number (or none) before the ride; nothing is logged while riding. Pure, no React.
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
  DEFAULT_RATE: 60,    // switched on for a ride that needs none: start here
  CHOICES: [30, 60, 90], // the setup's quick picks
  NOTICE_S: 45,        // a reminder leaves by itself after this much riding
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

// The tracker (CIQ-226), a bottle: how full it is, a line for each dose and the grams at the top.
// A ride with a length fills one bottle over the ride; an open-ended one (a free ride) an hour's
// bottle at a time, `bottle` counting them.
export function fuelBottle(t, rate, lengthS = null) {
  if (!(rate > 0)) return null
  const span = lengthS > 0 ? lengthS : 3600
  const bottle = lengthS > 0 ? 1 : Math.floor(t / span) + 1
  const into = lengthS > 0 ? Math.min(t, span) : t % span
  const start = (bottle - 1) * span
  const doses = []
  for (let at = FUEL.FIRST_MIN * 60; at < start + span; at += FUEL.EVERY_MIN * 60) if (at > start) doses.push((at - start) / span)
  return { fill: into / span, doses, bottle, grams: Math.round(rate * span / 3600) }
}

// The ride's fuel for the saved ride: { rate, target } (target = what the time ridden called for).
export const fuelTotals = (rate, t) => ({ rate: rate > 0 ? rate : 0, target: shouldHave(t, rate) })

// The suggestion from the rider's lab test (CIQ-217): with LT1 / LT2 switched on in My Lab, the
// workout's steps are read against them. Below LT1 the body burns mostly fat, between LT1 and LT2
// carbs take over, above LT2 almost all of it is carbs, so each band has its own g an hour, and the suggestion is their average over the workout.
export const LAB_FUEL = {
  below: 30,    // g / h below LT1
  between: 60,  // g / h between LT1 and LT2
  above: 90,    // g / h at or above LT2
}

// Which band these watts are in. thr = rideThresholds() ({ lt1: { watts }, lt2 }).
export function domainOf(watts, thr) {
  const lt1 = thr?.lt1?.watts, lt2 = thr?.lt2?.watts
  return lt1 && watts < lt1 ? 'below' : lt2 && watts >= lt2 ? 'above' : 'between'
}

// Before the ride: the workout's steps ({ dur s, v share of FTP }) against the test → the average
// g an hour it should call for, or null without FTP or watts on the test (then the rule's
// number stands). Under FUEL.NONE_UNDER_MIN: none, as for the rule.
export function labFuelPlan(steps, ftp, thr, lengthS) {
  if (!thr) return null
  const min = lengthS / 60
  if (min < FUEL.NONE_UNDER_MIN) return { rate: 0, source: 'none', reason: `Under ${FUEL.NONE_UNDER_MIN} minutes: water is enough` }
  if (!(ftp > 0) || !(thr.lt1?.watts || thr.lt2?.watts)) return null
  const secs = { below: 0, between: 0, above: 0 }
  for (const s of steps ?? []) secs[domainOf(s.v * ftp, thr)] += s.dur
  const total = secs.below + secs.between + secs.above
  if (!total) return null
  const grams = Object.keys(LAB_FUEL).reduce((g, d) => g + secs[d] * LAB_FUEL[d], 0)
  const rate = Math.round(grams / total / FUEL.ROUND_G) * FUEL.ROUND_G
  return { rate, source: 'lab', reason: `From your lab test: about ${rate} g an hour for this workout` }
}
