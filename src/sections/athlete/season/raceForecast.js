// Race-day forecast (CIQ-37): fitness, fatigue and form (CTL / ATL / TSB) on the morning of
// each upcoming race, projected from today's values with the planned load, and whether that
// form is in the race's target band. Pure; the same formula as everything else (lib/pmc.js).
import { addDays, pmcSeries, stepLoad } from '../../../lib/pmc'
import { weekStart } from '../overview/recap'
import { sessionTss } from '../calendar/planProgress'

// Form on race morning to aim for, by priority: fresh for an A race, a little tired is fine
// for a B race, and C races are trained through.
export const FORM_BANDS = { 'A Race': [5, 25], 'B Race': [-10, 15], 'C Race': [-25, 10] }
// Below this share of days with a known load (planned sessions or a season-plan target), the
// forecast would mostly be guessed rest days, so it isn't judged.
export const MIN_COVERAGE = 0.6
const MIN_CTL = 10 // too little riding to project from

const days = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)

// The planned load per day from `day` through `end`:
//   { date: { tss, source: 'planned' | 'target' | 'rest' | 'ridden' } }
// A day's planned sessions count first (bike workouts, scored by sessionTss); a week with a
// season-plan target spreads what's left of it (after rides so far and planned sessions)
// over its days with nothing planned; other days are rest. Today counts what was ridden if
// that's more than what's planned.
// workouts: { date: [items] }; weeks: seasonPlan().weeks; rides: [{ date, est_tss }].
export function plannedLoad({ workouts = {}, weeks = [], rides = [], day, end }) {
  const ridden = {}
  for (const r of rides) if (r.date) ridden[r.date] = (ridden[r.date] || 0) + (Number(r.est_tss) || 0)
  const planned = date => {
    const items = (workouts[date] ?? []).filter(w => w.type === 'bike')
    if (!items.length) return (workouts[date] ?? []).some(w => w.type === 'rest') ? 0 : null // a planned Rest day (CIQ-222)
    return items.reduce((s, w) => s + (sessionTss(w) ?? 0), 0)
  }
  const target = Object.fromEntries(weeks.filter(w => w.tss != null).map(w => [w.start, w.tss]))

  const out = {}
  for (let date = day; date <= end; date = addDays(date, 1)) {
    const p = planned(date)
    if (date === day && (ridden[date] || 0) >= (p ?? 0) && ridden[date] > 0) out[date] = { tss: ridden[date], source: 'ridden' }
    else if (p != null) out[date] = { tss: p, source: 'planned' }
    else out[date] = { tss: 0, source: 'rest' }
  }
  // Season-plan targets fill the unplanned days of each week.
  for (let mon = weekStart(day); mon <= end; mon = addDays(mon, 7)) {
    if (target[mon] == null) continue
    const sun = addDays(mon, 6)
    let left = target[mon]
    for (let d = mon; d < day; d = addDays(d, 1)) left -= ridden[d] || 0
    const open = []
    for (let d = mon > day ? mon : day; d <= sun && d <= end; d = addDays(d, 1)) {
      if (out[d].source === 'rest') open.push(d)
      else left -= out[d].tss
    }
    if (!open.length) continue
    // Days past `end` in this week take their share too, so the week isn't front-loaded.
    const share = Math.max(left, 0) / (open.length + Math.max(days(end, sun), 0))
    for (const d of open) out[d] = { tss: Math.round(share), source: 'target' }
  }
  return out
}

// TSS to take out of the last 7 days before the race (fatigued) or to add 3–14 days out
// (too fresh), spread evenly, to bring race-morning form to the band's nearest edge.
function adjustment(start, load, race, edge, kind) {
  const from = addDays(race, kind === 'cut' ? -7 : -14)
  const to = addDays(race, kind === 'cut' ? -1 : -3)
  const window = Object.keys(load).filter(d => d >= from && d <= to)
  if (!window.length) return null
  const formWith = delta => {
    let s = start
    for (const [d, { tss }] of Object.entries(load)) {
      if (d >= race) break
      const change = window.includes(d) ? delta / window.length : 0
      s = stepLoad(s, Math.max(0, tss + (kind === 'cut' ? -change : change)))
    }
    return s.tsb
  }
  const maxCut = window.reduce((s, d) => s + load[d].tss, 0)
  let lo = 0, hi = kind === 'cut' ? maxCut : 2000
  if (kind === 'cut' ? formWith(hi) < edge : formWith(hi) > edge) return null // can't get there
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    const ok = kind === 'cut' ? formWith(mid) >= edge : formWith(mid) <= edge
    if (ok) hi = mid; else lo = mid
  }
  return { tss: Math.ceil(hi / 5) * 5, days: window.length, from: window[0], to: window.at(-1) }
}

// raceForecasts({ races, workouts, weeks, rides, day }) → { [raceId]: forecast }, for races
// from `day` on. forecast: { date, days, priority, band: [lo, hi], ctl, atl, tsb (race
// morning, rounded), ctlNow, coverage (0–1), status: 'good' | 'fatigued' | 'fresh' |
// 'unknown', reason (with 'unknown': 'no-history' | 'thin-plan'), change: { kind: 'cut' |
// 'add', tss, days, from, to } | null }. Race morning = after the day before's load.
export function raceForecasts({ races = [], workouts = {}, weeks = [], rides = [], day }) {
  const upcoming = races.filter(r => r.date && r.date >= day).sort((a, b) => a.date.localeCompare(b.date))
  if (!upcoming.length) return {}
  const series = pmcSeries(rides.filter(r => r.date < day), addDays(day, -1))
  const last = series.at(-1)
  const start = last && last.date === addDays(day, -1) ? { ctl: last.ctl, atl: last.atl } : null
  const end = addDays(upcoming.at(-1).date, -1)
  const load = end >= day ? plannedLoad({ workouts, weeks, rides, day, end }) : {}

  const out = {}
  for (const race of upcoming) {
    const band = FORM_BANDS[race.priority] ?? FORM_BANDS['C Race']
    const base = { date: race.date, days: days(day, race.date), priority: race.priority, band, change: null }
    if (!start || start.ctl < MIN_CTL) {
      out[race.id] = { ...base, status: 'unknown', reason: 'no-history', ctl: null, atl: null, tsb: null, ctlNow: start ? Math.round(start.ctl) : null, coverage: 0 }
      continue
    }
    let s = start, known = 0, total = 0
    for (let d = day; d < race.date; d = addDays(d, 1)) {
      s = stepLoad(s, load[d].tss)
      total += 1
      if (load[d].source !== 'rest') known += 1
    }
    const coverage = total ? known / total : 1
    const tsb = Math.round(s.tsb)
    const f = { ...base, ctl: Math.round(s.ctl), atl: Math.round(s.atl), tsb, ctlNow: Math.round(start.ctl), coverage }
    if (coverage < MIN_COVERAGE) { out[race.id] = { ...f, status: 'unknown', reason: 'thin-plan' }; continue }
    const status = tsb < band[0] ? 'fatigued' : tsb > band[1] ? 'fresh' : 'good'
    const change = status === 'fatigued' ? adjustment(start, load, race.date, band[0], 'cut')
      : status === 'fresh' ? adjustment(start, load, race.date, band[1], 'add') : null
    out[race.id] = { ...f, status, change: change && { kind: status === 'fatigued' ? 'cut' : 'add', ...change } }
  }
  return out
}

const sign = n => (n > 0 ? `+${n}` : String(n))
const fmt = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// The forecast as words: { headline, detail } for the race card.
export function forecastText(f) {
  if (!f) return null
  if (f.status === 'unknown') {
    return f.reason === 'no-history'
      ? { headline: 'No forecast yet', detail: 'There aren’t enough rides yet to project your fitness to race day.' }
      : { headline: `Form ${sign(f.tsb)}?`, detail: `Too little is planned before this race to trust a forecast (${Math.round(f.coverage * 100)}% of days). Plan your sessions or set your usual week in the season plan.` }
  }
  const aim = `Aim for ${sign(f.band[0])} to ${sign(f.band[1])} for a${f.priority === 'A Race' ? 'n' : ''} ${f.priority.replace(' Race', '')} race.`
  const fitness = `Fitness ${f.ctl} on race day (${sign(f.ctl - f.ctlNow)} from today).`
  if (f.status === 'good') return { headline: `Form ${sign(f.tsb)}, on target`, detail: `${aim} ${fitness}` }
  const fix = f.change
    ? f.change.kind === 'cut'
      ? ` Take about ${f.change.tss} TSS out of ${fmt(f.change.from)}–${fmt(f.change.to)} to arrive fresher.`
      : ` About ${f.change.tss} TSS more over ${fmt(f.change.from)}–${fmt(f.change.to)} would sharpen you and still leave you fresh.`
    : f.status === 'fatigued' ? ' Even resting the last week won’t get you there: ease off earlier.' : ''
  return {
    headline: `Form ${sign(f.tsb)}, ${f.status === 'fatigued' ? 'too tired' : 'too fresh'}`,
    detail: `${aim} ${fitness}${fix}`,
  }
}

// The forecast as the end of one sentence, for the Overview (CIQ-142): 'form +12 projected, on
// target', '… too tired: take about 90 TSS out of Dec 12–18'. Unknown → null (nothing to add).
export function forecastLine(f) {
  if (!f || f.status === 'unknown' || f.tsb == null) return null
  const form = `form ${sign(f.tsb)} projected`
  if (f.status === 'good') return `${form}, on target`
  if (f.status === 'fatigued') {
    return `${form}, too tired: ${f.change ? `take about ${f.change.tss} TSS out of ${fmt(f.change.from)}–${fmt(f.change.to)}` : 'ease off earlier than the last week'}`
  }
  return `${form}, too fresh${f.change ? `: about ${f.change.tss} TSS more over ${fmt(f.change.from)}–${fmt(f.change.to)} would sharpen you` : ''}`
}

// Whether a race's forecast is worth acting on now: an A or B race whose projected form is
// outside its band. C races are trained through.
export const forecastOff = f => Boolean(f) && (f.priority === 'A Race' || f.priority === 'B Race') && (f.status === 'fatigued' || f.status === 'fresh')
