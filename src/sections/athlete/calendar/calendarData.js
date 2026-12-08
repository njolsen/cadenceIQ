import { toIsoDate } from '../../../lib/dates'
export const TODAY = toIsoDate()

// Planned sessions keyed by 'YYYY-MM-DD'. Empty until plans come from the backend.
export const TRAINING_PLAN = {}

export const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']

export const DAY_NAMES   = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']

// Months shown in the calendar: 12 before and 12 after the current month.
const MONTHS_BACK = 12
const MONTHS_AHEAD = 12

function monthsAround(center = new Date(), back = MONTHS_BACK, ahead = MONTHS_AHEAD) {
  const result = []
  for (let offset = -back; offset <= ahead; offset++) {
    const d = new Date(center.getFullYear(), center.getMonth() + offset, 1)
    const y = d.getFullYear(), m = d.getMonth()
    result.push({ year: y, month: m, key: `${y}-${m}` })
  }
  return result
}

export const MONTHS_RANGE = monthsAround()

export const ITEM_TYPE_COLOR = { bike: 'var(--color-blue)', gym: 'var(--color-icon)', event: 'var(--color-pink)', plan: 'var(--color-faint)' }

export function parsePlanSecs(str) {
  if (!str) return 0
  let s = 0
  const h = str.match(/(\d+)h/)
  const m = str.match(/(\d+)m/)
  if (h) s += parseInt(h[1]) * 3600
  if (m) s += parseInt(m[1]) * 60
  return s
}
