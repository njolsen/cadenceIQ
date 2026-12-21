export const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']

export const DAY_NAMES   = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']

// Months shown in the calendar: 12 before and 12 after today's month (today: 'YYYY-MM-DD'; the
// calendar recomputes them when the day moves on, CIQ-134).
const MONTHS_BACK = 12
const MONTHS_AHEAD = 12

export function monthsAround(today, back = MONTHS_BACK, ahead = MONTHS_AHEAD) {
  const center = new Date(`${today}T12:00:00`)
  const result = []
  for (let offset = -back; offset <= ahead; offset++) {
    const d = new Date(center.getFullYear(), center.getMonth() + offset, 1)
    const y = d.getFullYear(), m = d.getMonth()
    result.push({ year: y, month: m, key: `${y}-${m}` })
  }
  return result
}

export const ITEM_TYPE_COLOR = { bike: 'var(--color-blue)', gym: 'var(--color-icon)', mobility: 'var(--color-text-muted)', event: 'var(--color-pink)', plan: 'var(--color-faint)', rest: 'var(--color-text-muted)' }

// '1h 30m' → seconds (a day's ride summary's totalDuration).
export function durationSecs(str) {
  if (!str) return 0
  let s = 0
  const h = str.match(/(\d+)h/)
  const m = str.match(/(\d+)m/)
  if (h) s += parseInt(h[1]) * 3600
  if (m) s += parseInt(m[1]) * 60
  return s
}

const fmtSecs = s => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m`
}

// Rides → what a calendar card and the ride's detail show: totals, the longest ride first. null for none.
export function daySummary(acts) {
  if (!acts?.length) return null
  const sorted = [...acts].sort((a, b) => b.moving_time_s - a.moving_time_s)
  const totalTSS  = acts.reduce((s, a) => s + (a.est_tss || 0), 0)
  const totalSecs = acts.reduce((s, a) => s + (a.moving_time_s || 0), 0)
  const totalDist = acts.reduce((s, a) => s + parseFloat(a.distance_mi || 0), 0)
  return {
    count: acts.length,
    totalTSS: Math.round(totalTSS),
    tssEstimated: acts.some(a => a.tss_estimated), // any ride scored without power → show as "~"
    totalDuration: fmtSecs(totalSecs),
    totalDist: totalDist.toFixed(1),
    primary: sorted[0],
    all: sorted,
  }
}
