// Parts inventory and bike builds (CIQ-54): part types, build templates, rough prices for
// slots that have no part yet, and what a build costs. Prices are US dollars for now.

export const PART_TYPES = [
  'Frameset', 'Frame', 'Fork', 'Groupset', 'Rear Derailleur', 'Front Derailleur', 'Shifters', 'Crankset',
  'Bottom Bracket', 'Cassette', 'Chain', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Handlebars',
  'Stem', 'Aero Bars', 'Bar Tape', 'Grips', 'Pedals', 'Brakes', 'Rotors', 'Headset', 'Power Meter', 'Other',
]

// A wishlist bike is kept as a part of this type (CIQ-276): never owned, never in a build.
export const BIKE_TYPE = 'Bike'
export const isWishlistBike = p => p.type === BIKE_TYPE
// Where a wishlist part came from: only the kind of deal, never who posted it.
export const fromDealText = p => (p.fromDeal === 'listing' ? 'From a listing on CadenceIQ' : p.fromDeal === 'link' ? 'From a deal on CadenceIQ' : '')

export const PART_STATUSES = { owned: 'Owned', wishlist: 'Wishlist' }

// The slots a new build starts with, by bike type (the garage's BIKE_TYPES).
export const BUILD_TEMPLATES = {
  Road:            ['Frameset', 'Groupset', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Bar Tape', 'Pedals'],
  TT:              ['Frameset', 'Groupset', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Aero Bars', 'Pedals'],
  'Gravel Bike':   ['Frameset', 'Groupset', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Bar Tape', 'Pedals'],
  'Mountain Bike': ['Frameset', 'Groupset', 'Brakes', 'Wheels', 'Tires', 'Saddle', 'Seatpost', 'Cockpit', 'Grips', 'Pedals'],
}

// A typical new price range in dollars for an empty slot, so a build has a cost before
// every part is chosen. Rough market ranges, shown as ranges and labelled as estimates.
export const PRICE_RANGE = {
  Frameset: [1200, 9000], Frame: [800, 8000], Fork: [200, 1200], Groupset: [500, 3500],
  'Rear Derailleur': [80, 700], 'Front Derailleur': [40, 250], Shifters: [150, 600], Crankset: [150, 800],
  'Bottom Bracket': [30, 200], Cassette: [40, 400], Chain: [25, 80], Wheels: [400, 4000], Tires: [80, 200],
  Saddle: [80, 500], Seatpost: [40, 600], Cockpit: [100, 800], Handlebars: [50, 500], Stem: [30, 300],
  'Aero Bars': [150, 800], 'Bar Tape': [15, 60], Grips: [15, 60], Pedals: [30, 500], Brakes: [80, 400],
  Rotors: [40, 200], Headset: [30, 250], 'Power Meter': [300, 1500],
}

// Part types that can fill a slot besides its own name.
const ALSO_FITS = { Frameset: ['Frame'], Cockpit: ['Handlebars'], Brakes: ['Rotors'] }
export const fitsSlot = (part, slot) => part.type === slot || (ALSO_FITS[slot] ?? []).includes(part.type)

// The part in each slot of a build: { slot: part }.
export function slotParts(build, parts) {
  const out = {}
  for (const p of parts) if (p.buildId === build.id && build.slots.includes(p.buildSlot)) out[p.buildSlot] = p
  return out
}

// Parts that could go in a slot: the right type, and not already planned for another slot.
export const slotChoices = (build, slot, parts) =>
  parts.filter(p => fitsSlot(p, slot) && (!p.buildId || (p.buildId === build.id && p.buildSlot === slot)))

// What a build costs. spent = owned parts' prices; toBuy = wishlist parts' prices;
// estLow / estHigh = typical ranges for empty slots and unpriced parts;
// unknown = slots or parts with no price and no range. budgetLeft is against the high end,
// so 'over' means even the cheapest finish is over budget and 'maybe' that it depends.
export function buildCost(build, parts) {
  const filled = slotParts(build, parts)
  let spent = 0, toBuy = 0, estLow = 0, estHigh = 0
  const unknown = []
  for (const slot of build.slots) {
    const part = filled[slot]
    if (part && part.price != null) {
      if (part.status === 'owned') spent += part.price
      else toBuy += part.price
      continue
    }
    const range = PRICE_RANGE[part?.type ?? slot]
    if (range) { estLow += range[0]; estHigh += range[1] }
    else unknown.push(part?.name ?? slot)
  }
  const low = spent + toBuy + estLow
  const high = spent + toBuy + estHigh
  const budget = build.budget ?? null
  const fit = budget == null ? null : high <= budget ? 'under' : low > budget ? 'over' : 'maybe'
  return {
    spent, toBuy, estLow, estHigh, low, high, unknown, budget, fit,
    filled: Object.keys(filled).length, open: build.slots.length - Object.keys(filled).length,
  }
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
export const money = n => (n == null ? '—' : usd.format(n))
export const moneyRange = (low, high) => (low === high ? money(low) : `${money(low)}–${money(high)}`)
