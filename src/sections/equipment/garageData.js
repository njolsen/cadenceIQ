// Garage constants, default components per type, wear status helpers and the example
// garage (offered to an empty garage; never shown unless the athlete adds it).
// Distances here are miles, like the screen; services/garageApi.js stores metres.

import { todayIso } from '../../lib/dates.js'
import { bikeLinked, isIndoor } from '../../lib/rideBikes.js'

export const GROUPSET_BRANDS = ['Shimano', 'SRAM', 'Campagnolo']
export const GROUPSET_GROUPS = {
  Shimano:    ['Dura-Ace', 'Ultegra', '105', 'GRX', 'Tiagra', 'Sora'],
  SRAM:       ['Red', 'Force', 'Rival', 'Apex', 'Eagle', 'GX Eagle', 'NX Eagle'],
  Campagnolo: ['Super Record', 'Record', 'Chorus', 'Potenza', 'Centaur'],
}
export const GROUPSET_ACTUATION = ['Di2', 'Electronic', 'Mechanical', 'AXS', 'EPS']

export const BIKE_TYPES      = ['Road', 'TT', 'Gravel Bike', 'Mountain Bike']
export const EQUIPMENT_TYPES = ['Trainer', 'Stationary Bike', 'Shoes', 'Helmet']
export const TYPE_COLORS   = { Road: 'var(--color-blue)', TT: 'var(--color-blue-text)', 'Gravel Bike': 'var(--color-icon)', 'Mountain Bike': 'var(--color-icon)', Trainer: 'var(--color-faint)', 'Stationary Bike': 'var(--color-faint)', Shoes: 'var(--color-icon)', Helmet: 'var(--color-faint)' }
export const TYPE_PLACEHOLDERS = {
  Road: 'e.g. Trek Emonda SL 6',
  TT: 'e.g. Canyon Speedmax CF SLX',
  'Gravel Bike': 'e.g. Specialized Diverge STR',
  'Mountain Bike': 'e.g. Santa Cruz Tallboy',
  Trainer: 'e.g. Wahoo KICKR Core',
  'Stationary Bike': 'e.g. Peloton Bike+',
  Shoes: 'e.g. Shimano RC902 S-Phyre',
  Helmet: 'e.g. Giro Aether MIPS',
}
export const TYPE_DESCS = {
  Road: 'Pavement, endurance, or criterium',
  TT: 'Time trial or triathlon aero setup',
  'Gravel Bike': 'Mixed terrain, bikepacking, or gravel racing',
  'Mountain Bike': 'Trail, XC, or enduro off-road',
  Trainer: 'Smart or wheel-on trainer',
  'Stationary Bike': 'Peloton, spin bike, or stationary',
  Shoes: 'Road or TT cycling shoes',
  Helmet: 'Road, TT, or aero helmet',
}

// Helmets wear by age, not distance.
export const isAgeBased = bike => bike.type === 'Helmet'

export function defaultComponents(type) {
  const chain = { name: 'Chain', limit: 2500,  note: 'Replace at 2,500 mi or when stretch reaches 0.75%.' }

  if (type === 'TT') return [
    chain,
    { name: 'Rear Tyre (TT)',  limit: 2500,  note: 'Inspect tread depth regularly. Replace if centre knob is worn flat before a race.' },
    { name: 'Front Tyre (TT)', limit: 3000,  note: 'Front tyre wears slower. Check for cuts or embedded debris after each outdoor ride.' },
    { name: 'Bar Tape',        limit: 2000,  note: 'Replace when grip feels worn or tape is fraying at the ends.' },
    { name: 'Cassette',        limit: 5000,  note: 'Typically replaced every 2nd chain cycle. Inspect for shark-fin tooth profile.' },
  ]

  if (type === 'Gravel Bike') return [
    chain,
    { name: 'Rear Tyre',    limit: 3000,  note: 'Gravel tyre wear depends on surface. Check tread depth and sidewalls after long rides.' },
    { name: 'Front Tyre',   limit: 3500,  note: 'Front tyre wears slower on mixed terrain. Check sealant monthly if running tubeless.' },
    { name: 'Bar Tape',     limit: 2000,  note: 'Gravel riding is hard on tape. Replace when grip or cushioning feels worn.' },
    { name: 'Brake Pads',   limit: 4000,  note: 'Disc or rim — inspect pad material thickness after wet or muddy rides.' },
    { name: 'Cassette',     limit: 5000,  note: 'Typically replaced every 2nd chain cycle.' },
  ]

  if (type === 'Mountain Bike') return [
    chain,
    { name: 'Rear Tyre',          limit: 2000,  note: 'MTB tyres wear faster. Inspect knob depth after muddy rides.' },
    { name: 'Front Tyre',         limit: 2500,  note: 'Check sealant levels monthly if running tubeless.' },
    { name: 'Brake Pads (disc)',   limit: 3000,  note: 'Replace when pad material is under 1 mm. Bed in new pads before trail riding.' },
    { name: 'Cassette',           limit: 4000,  note: 'Inspect for shark-fin tooth profile at each chain swap.' },
    { name: 'Fork Service',        limit: 5000,  note: 'Lower leg service every 50 hrs, full rebuild every 200 hrs.' },
  ]

  if (type === 'Trainer') return [
    { name: 'Trainer Tyre',    limit: 5000,  note: 'Trainer tyres wear faster indoors. Replace when flat spots appear or grip diminishes.' },
    { name: 'Drive Belt',      limit: 8000,  note: 'Listen for clicking or resistance variation — early signs of belt wear.' },
    { name: 'Cassette',        limit: 5000,  note: 'Trainer cassette sees consistent ERG load. Inspect at each chain swap.' },
    { name: 'Trainer Chain',   limit: 2500,  note: 'Dedicated trainer chain. Indoor riding is consistent load — chains wear predictably.' },
  ]

  if (type === 'Stationary Bike') return [
    { name: 'Drive Belt',         limit: 10000,  note: 'Replace if you hear squeaking or feel inconsistent resistance.' },
    { name: 'Brake / Resistance', limit: 5000,  note: 'Friction felt or magnetic resistance system. Service if resistance feels uneven.' },
    { name: 'Pedals',             limit: 8000,  note: 'Check pedal bearings annually. Replace if you feel play or grinding.' },
  ]

  if (type === 'Shoes') return [
    { name: 'Cleats', limit: 2000,  note: 'Replace every 2,000 mi or when contact points show visible wear. Worn cleats affect release and knee tracking.' },
  ]

  if (type === 'Helmet') return [
    { name: 'Road Helmet', limit: null,  note: 'Helmet age determines condition. Under 5 years: good. 5–7 years: recommend replacing. 7+ years: overdue.' },
  ]

  // Road (default)
  return [
    chain,
    { name: 'Rear Tyre',  limit: 3000,  note: 'Inspect tread depth — replace when centre knob is worn flat.' },
    { name: 'Front Tyre', limit: 3500,  note: 'Front tyre wears slower than rear. Check for cuts after rides.' },
    { name: 'Bar Tape',   limit: 2000,  note: 'Replace when grip feels worn or tape is fraying.' },
    { name: 'Brake Pads', limit: 5000,  note: 'Inspect pad groove depth — replace when grooves disappear.' },
    { name: 'Cassette',   limit: 5000,  note: 'Typically replaced every 2nd chain cycle.' },
  ]
}

// ─── Wear status ──────────────────────────────────────────────────────────────

export const STATUS = {
  good:    { bar: 'var(--color-good)', label: 'Good',         badge: { bg: 'rgb(var(--rgb-good) / 0.10)',  text: 'var(--color-good-text)' } },
  soon:    { bar: 'var(--color-medium)', label: 'Replace soon',  badge: { bg: 'rgb(var(--rgb-medium) / 0.12)', text: 'var(--color-medium-text)' } },
  now:     { bar: 'var(--color-bad)', label: 'Replace now',   badge: { bg: 'rgb(var(--rgb-bad) / 0.12)',  text: 'var(--color-bad-text)' } },
  overdue: { bar: 'var(--color-bad-text)', label: 'Overdue',       badge: { bg: 'rgb(var(--rgb-bad) / 0.14)', text: 'var(--color-bad-deep)' } },
}

const DAY_MS = 86400000
const dayOf = iso => new Date(iso + 'T12:00:00').getTime()

// When a component went on: the bike's purchase date if it came with the bike, else its own date.
export const installDate = (comp, bike) => (comp.installedWithBike ? bike.purchasedOn : comp.lastReplaced) || ''

// Tyres, brake pads and rims don't wear on an indoor trainer; drivetrain parts and the rest do.
// A part named for the trainer (e.g. 'Trainer Tyre') counts indoor rides.
export const outdoorOnly = comp => /tyre|tire|brake|rim/i.test(comp.name) && !/trainer/i.test(comp.name)

// Wear in miles = miles already on it when installed + miles ridden on the bike since.
// A bike whose rides are counted (bikeLinked(): linked to a Strava bike, CIQ-22, or a default
// bike, CIQ-118; bike.rides = [{ date, miles, indoor }] from ridesByBike() in lib/rideBikes.js)
// counts the real distance of its rides since the install date; indoor rides are
// left out for outdoorOnly() parts. Otherwise "ridden since" is estimated from the bike's
// odometer, spread evenly over the days since purchase (estimated: true, shown with ~).
// → { miles, base, ridden, indoor, estimated, linked, installedOn, missing } where indoor is
//   the indoor miles included (or left out, for outdoorOnly parts) and missing names what's
//   needed to count ridden miles ('install date' | 'purchase date' | 'odometer'), or null.
export function componentWear(comp, bike, today = todayIso()) {
  const base = Number(comp.miles) || 0
  const installedOn = installDate(comp, bike)
  const linked = bikeLinked(bike)
  const result = (ridden, missing, indoor = 0) =>
    ({ miles: base + ridden, base, ridden, indoor, estimated: !linked && ridden > 0, linked, installedOn, missing })
  if (!installedOn) return result(0, comp.installedWithBike ? 'purchase date' : 'install date')
  if (linked) {
    const since = (bike.rides ?? []).filter(r => r.date >= installedOn && r.date <= today)
    const skipIndoor = outdoorOnly(comp)
    const counted = since.filter(r => !(skipIndoor && r.indoor))
    const indoor = since.filter(r => r.indoor).reduce((sum, r) => sum + r.miles, 0)
    return result(Math.round(counted.reduce((sum, r) => sum + r.miles, 0)), null, Math.round(indoor))
  }
  if (!bike.purchasedOn) return result(0, 'purchase date')
  if (!bike.miles) return result(0, 'odometer')
  const owned = Math.max(1, (dayOf(today) - dayOf(bike.purchasedOn)) / DAY_MS)
  const since = Math.max(0, Math.min(owned, (dayOf(today) - Math.max(dayOf(installedOn), dayOf(bike.purchasedOn))) / DAY_MS))
  return result(Math.round(bike.miles * since / owned), null)
}

// Rides that carry a Strava gear id → { gearId: [{ date, miles, indoor }] } (each ride once:
// rides from one source are never duplicates of each other) and a summary per gear for the
// bike picker: [{ id, rides, miles, indoorMiles, lastDate }], most recently ridden first.
const M_PER_MI = 1609.344
export function gearRides(rows) {
  const byGear = {}
  for (const r of rows) {
    if (!r.gear_external_id || !r.date) continue
    const indoor = isIndoor(r)
    ;(byGear[r.gear_external_id] ??= []).push({ date: r.date, miles: (Number(r.distance_m) || 0) / M_PER_MI, indoor })
  }
  const summary = Object.entries(byGear).map(([id, rides]) => ({
    id,
    rides: rides.length,
    miles: Math.round(rides.reduce((s, r) => s + r.miles, 0)),
    indoorMiles: Math.round(rides.filter(r => r.indoor).reduce((s, r) => s + r.miles, 0)),
    lastDate: rides.reduce((d, r) => (r.date > d ? r.date : d), ''),
  })).sort((a, b) => b.lastDate.localeCompare(a.lastDate))
  return { byGear, summary }
}

export function deriveStatus(miles, limit) {
  if (!limit) return 'good'
  const pct = miles / limit
  if (pct >= 1)    return 'overdue'
  if (pct >= 0.9)  return 'now'
  if (pct >= 0.75) return 'soon'
  return 'good'
}

// The most worn part with a wear limit (CIQ-259), for a closed bike card's glance:
// { name, pct (0–100+, rounded), status } or null when no part has a limit.
export function mostWorn(bike, components, today = todayIso()) {
  let best = null
  for (const c of components) {
    if (!c.limit) continue
    const miles = componentWear(c, bike, today).miles
    const pct = Math.round((miles / c.limit) * 100)
    if (!best || pct > best.pct) best = { name: c.name, pct, status: deriveStatus(miles, c.limit) }
  }
  return best
}

export function deriveAgeStatus(purchasedOn) {
  if (!purchasedOn) return 'good'
  const years = (Date.now() - new Date(purchasedOn)) / (365.25 * 86400000)
  if (years >= 7) return 'overdue'
  if (years >= 5) return 'soon'
  return 'good'
}

export function computeOwned(dateStr) {
  if (!dateStr) return null
  const purchased = new Date(dateStr + 'T12:00:00')
  const now = new Date()
  if (isNaN(purchased) || purchased > now) return null
  // Whole calendar months, so a purchase exactly 4 years ago reads "4 years"
  let months = (now.getFullYear() - purchased.getFullYear()) * 12 + now.getMonth() - purchased.getMonth()
  if (now.getDate() < purchased.getDate()) months--
  if (months < 1) {
    const totalDays = Math.floor((now - purchased) / 86400000)
    return `${totalDays} day${totalDays !== 1 ? 's' : ''}`
  }
  if (months < 12) return `${months} month${months !== 1 ? 's' : ''}`
  const years = Math.floor(months / 12)
  const remMonths = months % 12
  return remMonths > 0 ? `${years}y ${remMonths}mo` : `${years} year${years !== 1 ? 's' : ''}`
}

// A refit is worth it once the fit is over 6 months old and weight has moved 2 kg or more.
export function isRefitNeeded(fit, weightKg) {
  if (!fit?.fitDate || fit.weightKg == null || weightKg == null) return false
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  return new Date(fit.fitDate) < sixMonthsAgo && Math.abs(weightKg - fit.weightKg) >= 2
}

// Starting rows for a bike's first fit.
export const FIT_MEASUREMENTS = ['Saddle Height', 'Saddle Setback', 'Stack', 'Reach']

// ─── Example garage ───────────────────────────────────────────────────────────

const EXAMPLE_BIKES = [
  { key: 'speedmax', name: 'Canyon Speedmax', type: 'TT', miles: 2100, purchasedOn: '2022-03-10',
    groupset: { brand: 'Shimano', group: 'Ultegra', actuation: 'Di2' }, wheelset: { brand: 'HED Jet', depth: '90mm' } },
  { key: 'emonda', name: 'Trek Emonda', type: 'Road', miles: 890, purchasedOn: '2021-08-15',
    groupset: { brand: 'Shimano', group: 'Dura-Ace', actuation: 'Di2' }, wheelset: { brand: 'Bontrager Aeolus', depth: '51mm' } },
  { key: 'zwift', name: 'Zwift / Trainer', type: 'Trainer', miles: 6200, purchasedOn: '2020-11-01' },
  { key: 'shoes', name: 'Cycling Shoes', type: 'Shoes', miles: 3200, purchasedOn: '2023-02-20' },
  { key: 'helmet', name: 'Road Helmet', type: 'Helmet', miles: 0, purchasedOn: '2022-06-01' },
]

const EXAMPLE_COMPONENTS = {
  speedmax: [
    {
      name: 'Chain',
      miles: 1820, limit: 2500,
      note: 'Chain is at 73% wear. Measured at 0.5% stretch. Replace at 2,500 mi or 0.75% stretch to protect the cassette.',
    },
    {
      name: 'Rear Tyre (GP5000 TT)',
      miles: 2100, limit: 2500,
      note: 'Getting close to replacement threshold. Inspect tread depth — if centre knob is worn flat, replace before next race.',
    },
    {
      name: 'Front Tyre (GP5000 TT)',
      miles: 2100, limit: 3000,
      note: 'Front tyre wears slower than rear. Still well within range. Check for cuts or embedded debris after each outdoor ride.',
    },
    {
      name: 'Brake Pads',
      miles: 2100, limit: 5000,
      note: 'Rim brake pads are at ~42% wear. Inspect pad groove depth — replace when grooves disappear.',
    },
    {
      name: 'Bar Tape',
      miles: 2100, limit: 2000,
      note: 'Bar tape is overdue for replacement. Worn tape affects grip and can introduce small handling imprecision — worth doing before a race block.',
    },
    {
      name: 'Cassette (11-28)',
      miles: 4200, limit: 5000,
      note: 'Cassette is typically replaced every 2nd chain. This is the second chain cycle — inspect for shark-fin tooth profile.',
    },
  ],
  emonda: [
    {
      name: 'Chain',
      miles: 3800, limit: 2500,
      note: 'Chain is past its replacement interval. At this point, a stretched chain accelerates cassette and chainring wear significantly. Replace immediately.',
    },
    {
      name: 'Rear Tyre (GP5000)',
      miles: 2900, limit: 3000,
      note: 'At 97% of replacement limit. Do not use for an outdoor ride without inspecting for cuts. Replace before next road session.',
    },
    {
      name: 'Front Tyre (GP5000)',
      miles: 2900, limit: 3500,
      note: 'Front tyre is in good condition. Continue monitoring.',
    },
    {
      name: 'Brake Pads (Rim)',
      miles: 3800, limit: 5000,
      note: 'Pad wear is normal. Re-inspect after any wet weather riding.',
    },
    {
      name: 'Handlebar Tape',
      miles: 1200, limit: 2000,
      note: 'Bar tape in good condition.',
    },
    {
      name: 'Cables & Housing',
      miles: 3800, limit: 4000,
      note: 'Shift and brake cable housing should be replaced annually or at ~4,000 mi. Inspect for fraying at clamp points.',
    },
  ],
  zwift: [
    {
      name: 'Trainer Tyre (Tacx)',
      miles: 6200, limit: 5000,
      note: 'Trainer tyres wear differently from road tyres — flat spots and rubber debris are signs of wear. This one is past limit; replace to prevent slippage during ERG sessions.',
    },
    {
      name: 'Drive Belt',
      miles: 6200, limit: 8000,
      note: 'KICKR drive belt is within range. Listen for clicking or resistance variation — early signs of belt wear.',
    },
    {
      name: 'Cassette (11-28)',
      miles: 4100, limit: 5000,
      note: 'Trainer cassette is separate from road cassettes. It sees consistent ERG load — inspect for wear at common resistance zones.',
    },
    {
      name: 'Trainer Chain',
      miles: 2200, limit: 2500,
      note: 'Dedicated trainer chain approaching replacement. Indoor riding is consistent load so chains wear predictably here — plan replacement within 200 mi.',
    },
  ],
  shoes: [
    {
      name: 'Cleats',
      miles: 3200, limit: 2000,
      note: 'Cleats are past replacement interval. Worn cleats can cause unintended release or knee tracking issues. Replace before next ride.',
    },
  ],
  helmet: [
    {
      name: 'Road Helmet',
      miles: 0, limit: null,
      note: 'Helmet age determines condition. Under 5 years: good. 5–7 years: recommend replacing. 7+ years: overdue — foam degrades over time even without visible damage.',
    },
  ],
}

const EXAMPLE_FITS = {
  speedmax: { fitDate: '2025-03-01', fitter: 'Retül @ Trek Store', weightKg: 76, measurements: [
    { label: 'Saddle Height', value: '710 mm' }, { label: 'Saddle Setback', value: '−12 mm' }, { label: 'Stack', value: '548 mm' },
    { label: 'Reach', value: '392 mm' }, { label: 'Pad Width', value: '84 mm' }, { label: 'Pad Offset', value: '+5 mm' },
  ] },
  emonda: { fitDate: '2023-11-01', fitter: 'Retül @ Trek Store', weightKg: 72, measurements: [
    { label: 'Saddle Height', value: '725 mm' }, { label: 'Saddle Setback', value: '+8 mm' }, { label: 'Stack', value: '530 mm' },
    { label: 'Reach', value: '380 mm' }, { label: 'Bar Width', value: '42 cm' }, { label: 'Cleat Float', value: '4.5°' },
  ] },
}

// [{ bike, components, fit }] ready to save
export const EXAMPLE_GARAGE = EXAMPLE_BIKES.map(({ key, ...bike }) => ({
  bike,
  components: EXAMPLE_COMPONENTS[key] ?? [],
  fit: EXAMPLE_FITS[key] ?? null,
}))

// The header's line (CIQ-259): '3 bikes · 1 piece of equipment · 4 parts need attention'.
export function garageSummary(active, reminders) {
  const bikes = active.filter(b => BIKE_TYPES.includes(b.type)).length
  const gear = active.length - bikes
  const parts = reminders.length
  const bits = [
    `${bikes} bike${bikes === 1 ? '' : 's'}`,
    gear ? `${gear} piece${gear === 1 ? '' : 's'} of equipment` : null,
    parts ? `${parts} part${parts === 1 ? ' needs' : 's need'} attention` : 'nothing needs attention',
  ]
  return bits.filter(Boolean).join(' · ')
}

// Each part's status on one bike or item (CIQ-268): age for helmets, wear against the limit
// otherwise. → [{ id, name, status, pct }] in the parts' order; pct is null without a limit.
export function partStatuses(bike, components, today = todayIso()) {
  const ageBased = isAgeBased(bike)
  return components.map(c => {
    if (ageBased) return { id: c.id, name: c.name, status: deriveAgeStatus(bike.purchasedOn), pct: null }
    const miles = componentWear(c, bike, today).miles
    return { id: c.id, name: c.name, status: deriveStatus(miles, c.limit), pct: c.limit ? Math.round((miles / c.limit) * 100) : null }
  })
}

// The garage header's numbers (CIQ-268), from the active bikes and items and their parts:
// { bikes, gear, miles (the bikes' odometers added up), parts, attention, healthy (0–100, or
// null with no parts) }.
export function garageStats(active, componentsByBike, today = todayIso()) {
  const bikes = active.filter(b => BIKE_TYPES.includes(b.type))
  const all = active.flatMap(b => partStatuses(b, componentsByBike[b.id] ?? [], today))
  const good = all.filter(p => p.status === 'good').length
  return {
    bikes: bikes.length,
    gear: active.length - bikes.length,
    miles: Math.round(bikes.reduce((sum, b) => sum + (Number(b.miles) || 0), 0)),
    parts: all.length,
    attention: all.length - good,
    healthy: all.length ? Math.round((good / all.length) * 100) : null,
  }
}
