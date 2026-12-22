import { rowToActivity } from './activityRows.js'
import { mergeActivities } from './mergeActivities.js'

// Fitness (CTL), fatigue (ATL) and form (TSB): the standard Performance Management Chart.
// CTL = 42-day and ATL = 7-day exponentially weighted averages of daily TSS; TSB = CTL - ATL.
// Pure: the Analytics screen and the nightly job (server/jobs/sync.cjs) both use this, so the
// stored `daily_metrics` rows and the screen always agree.
//
// A series starts at 0 on the first ride in the window (HISTORY_DAYS before `end`) and runs
// one row per day through `end`, so its values don't depend on which range a chart shows.

const K_CTL = 1 - Math.exp(-1 / 42)
const K_ATL = 1 - Math.exp(-1 / 7)
export const HISTORY_DAYS = 730

const round2 = v => Math.round(v * 100) / 100

// One day of the formula: yesterday's { ctl, atl } plus the day's TSS → that day's values
// (unrounded). pmcSeries and extendTo run on it, and the Overview's options use it to show
// what a planned day would do to tomorrow's form.
export function stepLoad({ ctl, atl }, tss) {
  const c = ctl + K_CTL * (tss - ctl)
  const a = atl + K_ATL * (tss - atl)
  return { ctl: c, atl: a, tsb: c - a }
}

// 'YYYY-MM-DD' ± n days, by calendar date (no time zone involved).
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const historyStart = end => addDays(end, -HISTORY_DAYS)

// [activity] → { 'YYYY-MM-DD': tss }, rides before `start` left out.
export function dailyTss(activities, start) {
  const out = {}
  for (const a of activities) {
    if (!a.date || a.date < start) continue
    out[a.date] = (out[a.date] || 0) + (a.est_tss || 0)
  }
  return out
}

// → [{ date, tss, ctl, atl, tsb }] from the first day with load through `end`; [] with none.
// Values are kept to 2 decimals (what daily_metrics stores); round again for display.
export function pmcSeries(activities, end) {
  const tssByDate = dailyTss(activities, historyStart(end))
  const first = Object.keys(tssByDate).filter(d => d <= end).sort()[0]
  if (!first) return []
  const out = []
  let ctl = 0, atl = 0
  for (let date = first; date <= end; date = addDays(date, 1)) {
    const tss = tssByDate[date] || 0
    const next = stepLoad({ ctl, atl }, tss)
    ctl = next.ctl; atl = next.atl
    out.push({ date, tss: Math.round(tss * 10) / 10, ctl: round2(ctl), atl: round2(atl), tsb: round2(ctl - atl) })
  }
  return out
}

// Saved `activities` rows → the series, exactly as the app computes it from loaded rides:
// each row scored at `scoring` (the FTP or { ftp, thresholdHr }, CIQ-243), rides recorded
// by several sources counted once.
export function pmcFromRows(rows, scoring, end) {
  return pmcSeries(mergeActivities(rows.map(r => rowToActivity(r, scoring))), end)
}

// A stored series carried forward to `end` with rest days (no load), so today's values show
// even before today's row is written.
export function extendTo(series, end) {
  if (!series.length) return series
  const out = [...series]
  let { ctl, atl } = out[out.length - 1]
  for (let date = addDays(out[out.length - 1].date, 1); date <= end; date = addDays(date, 1)) {
    const next = stepLoad({ ctl, atl }, 0)
    ctl = next.ctl; atl = next.atl
    out.push({ date, tss: 0, ctl: round2(ctl), atl: round2(atl), tsb: round2(ctl - atl) })
  }
  return out
}
