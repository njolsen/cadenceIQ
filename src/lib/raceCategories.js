// USA Cycling racing categories per discipline (CIQ-63). Entered by the rider in Profile until
// a usable USA Cycling lookup exists; stored as profiles.race_categories, e.g. { road: '1', cx: '2' }.

export const DISCIPLINES = [
  { id: 'road',   label: 'Road',   short: 'Road',   cats: ['1', '2', '3', '4', '5'] },
  { id: 'gravel', label: 'Gravel', short: 'Gravel', cats: ['Pro', '1', '2', '3', '4', '5'] },
  { id: 'cx',     label: 'Cyclocross', short: 'CX', cats: ['1', '2', '3', '4', '5'] },
  { id: 'mtb',    label: 'Mountain bike', short: 'MTB', cats: ['Pro', '1', '2', '3'] },
  { id: 'track',  label: 'Track',  short: 'Track',  cats: ['1', '2', '3', '4', '5'] },
]

// Keeps only known disciplines with a category that discipline has; anything else is dropped.
export function cleanCategories(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const d of DISCIPLINES) {
    const c = raw[d.id] == null ? '' : String(raw[d.id])
    if (d.cats.includes(c)) out[d.id] = c
  }
  return out
}

// One badge label per discipline with a category, in DISCIPLINES order: 'Cat 1 Road', 'Pro MTB'.
export function categoryBadges(raw) {
  const cats = cleanCategories(raw)
  return DISCIPLINES.filter(d => cats[d.id]).map(d => {
    const c = cats[d.id]
    return `${c === 'Pro' ? 'Pro' : `Cat ${c}`} ${d.short}`
  })
}

// A USA Cycling license number is digits only; returns the cleaned value or null when empty.
export function cleanLicense(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits ? digits.slice(0, 10) : null
}
