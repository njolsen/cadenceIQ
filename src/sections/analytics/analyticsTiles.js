import { visiblePmc } from './analyticsCharts'
import { pathGap } from '../../lib/ctlPath'

const signed = n => (n > 0 ? `+${n}` : `${n}`)

// Today's fitness / fatigue / form on the days shown, how fitness moved over the last 4 weeks,
// and the gap to the plan's target path. pmc: the whole series.
export function loadNow(pmc, days, ctlTarget) {
  const shown = visiblePmc(pmc, days)
  const today = shown[shown.length - 1] ?? {}
  const monthAgo = shown[shown.length - 29] ?? {}
  const change = today.ctl != null && monthAgo.ctl != null ? today.ctl - monthAgo.ctl : null
  const gap = today.date ? pathGap(ctlTarget, today.date, pmc[pmc.length - 1]?.ctl) : null
  return { today, change, gap }
}

// The header tiles for Analytics → Load (CIQ-296): fitness with its 4-week change, fatigue, form
// and, with a target CTL, the gap to the path.
export function loadTiles(pmc, days, ctlTarget) {
  const { today, change, gap } = loadNow(pmc, days, ctlTarget)
  const tiles = [
    { label: 'Fitness (CTL)', value: today.ctl, note: change ? signed(change) : null },
    { label: 'Fatigue (ATL)', value: today.atl },
    { label: 'Form (TSB)', value: today.tsb != null ? signed(today.tsb) : null },
  ]
  if (gap) {
    tiles.push({
      label: `Path to ${ctlTarget.target}`,
      value: gap.text === 'on path' ? 'On path' : `${signed(gap.gap)} ${gap.gap > 0 ? 'above' : 'below'}`,
    })
  }
  return tiles
}

// The header tiles for Analytics → Performance: FTP, W/kg and the hours and rides in the range.
export function performanceTiles(activities, range, { ftp, weight }, now = new Date()) {
  const cutoff = new Date(now)
  cutoff.setDate(cutoff.getDate() - range.days)
  const inRange = activities.filter(a => a.date && new Date(`${a.date}T12:00:00`) >= cutoff)
  const hours = +inRange.reduce((s, a) => s + (a.moving_time_s || 0) / 3600, 0).toFixed(1)
  return [
    { label: 'FTP', value: ftp ? `${ftp} W` : null },
    { label: 'W/kg', value: ftp && weight ? +(ftp / weight).toFixed(1) : null },
    { label: `Hours, last ${range.long}`, value: hours },
    { label: `Rides, last ${range.long}`, value: inRange.length },
  ]
}
