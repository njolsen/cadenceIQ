// Shared by Analytics' tabs: the ranges, chart styling and the PMC's range / weekly views.
import { toIsoDate, todayIso } from '../../lib/dates'
import { addDays } from '../../lib/pmc'

export const RANGES = [
  { label: '4W',  days: 28,  long: '4 weeks'  },
  { label: '12W', days: 84,  long: '12 weeks' },
  { label: '6M',  days: 180, long: '6 months' },
  { label: '1Y',  days: 365, long: 'year'     },
]

export const AXIS_STYLE = { fontSize: 11, fill: 'var(--color-text-muted)', fontFamily: 'DM Mono, monospace' }
export const GRID_PROPS = { strokeDasharray: '3 0', stroke: 'rgb(var(--rgb-ink) / 0.06)', vertical: false }
export const Y_TICKS = 4

// A label at the end of a line (CIQ-298): "CTL 45" in the line's own colour, on the point at
// `index` only, so the chart names its series where they end. Use it as a <Line label>; the
// chart's right margin leaves the room. color: a -text shade, readable on white.
export function endLabel(index, text, color) {
  return function EndLabel({ x, y, index: i }) {
    if (i !== index || x == null || y == null) return null
    return <text x={x + 8} y={y} dy={4} fontSize={12} fontWeight={600} fill={color} className="data-value">{text}</text>
  }
}

// A line's last point with a soft halo (CIQ-323): use as a <Line dot>, with `index` the last
// point; every other point draws nothing. color: the line's fill colour (a var() token).
export function glowDot(index, color) {
  return function GlowDot({ cx, cy, index: i }) {
    if (i !== index || cx == null || cy == null) return <g key={i} />
    return (
      <g key={i} aria-hidden="true">
        <circle cx={cx} cy={cy} r={8} fill={color} fillOpacity={0.2} />
        <circle cx={cx} cy={cy} r={4} fill={color} stroke="var(--color-white)" strokeWidth={1.5} />
      </g>
    )
  }
}

// The PMC series comes from lib/pmc.js (shared with the nightly job); this only picks the range.
export function visiblePmc(series, days) {
  const from = addDays(todayIso(), -days)
  return series.filter(p => p.date >= from).map(p => ({
    ...p,
    label: new Date(p.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    ctl: Math.round(p.ctl), atl: Math.round(p.atl), tsb: Math.round(p.tsb),
  }))
}

// Daily points → weekly TSS (weeks start Monday).
export function groupByWeek(points) {
  const map = {}
  points.forEach(p => {
    const d   = new Date(p.date + 'T12:00:00')
    const dow = d.getDay() || 7
    d.setDate(d.getDate() - (dow - 1)) // roll back to Monday
    const key = toIsoDate(d)
    if (!map[key]) map[key] = { week: key, label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), tss: 0 }
    map[key].tss += p.tss
  })
  return Object.values(map)
    .sort((a, b) => a.week.localeCompare(b.week))
    .map(w => ({ ...w, tss: Math.round(w.tss) }))
}

export function tickInterval(days) {
  if (days <= 28)  return 6
  if (days <= 84)  return 13
  if (days <= 180) return 29
  return 59
}
