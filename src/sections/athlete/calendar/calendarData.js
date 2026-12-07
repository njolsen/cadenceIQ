import { toIsoDate } from '../../../lib/dates'
export const TODAY = toIsoDate()

// Full June 2026 training plan — keyed by ISO date string
export const TRAINING_PLAN = {}

export const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']

export const DAY_NAMES   = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']

export const MONTHS_RANGE = (() => {
  const result = []
  for (let offset = -3; offset <= 14; offset++) {
    let y = 2026, m = 5 + offset
    while (m > 11) { m -= 12; y++ }
    while (m < 0)  { m += 12; y-- }
    result.push({ year: y, month: m, key: `${y}-${m}` })
  }
  return result
})()

export const ITEM_TYPE_COLOR = { bike: '#00C896', gym: '#A78BFA', event: '#FF2D78', plan: '#F59E0B' }

export function parsePlanSecs(str) {
  if (!str) return 0
  let s = 0
  const h = str.match(/(\d+)h/)
  const m = str.match(/(\d+)m/)
  if (h) s += parseInt(h[1]) * 3600
  if (m) s += parseInt(m[1]) * 60
  return s
}
