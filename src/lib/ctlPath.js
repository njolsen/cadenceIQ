// A target fitness (CTL) for the goal race and the path to it (CIQ-184). Pure.
// The path is two straight lines: from the CTL on the day it was set to the target at the start
// of the taper (the build), then down by TAPER_DIP to race day (the taper sheds fatigue and
// a little fitness). It's saved with the plan (training_plans.ctl_target), so it doesn't move
// when the rides do; Analytics → Load and the calendar header measure today's CTL against it.
import { addDays } from './pmc.js'

export const CTL_PATH = {
  SAFE_RAMP: 4,    // CTL a week a rider can usually build at, easier weeks included (the suggestion)
  STEEP_RAMP: 7,   // above this a week the path is too steep: injury, illness and burnout risk
  TAPER_DAYS: 10,  // the taper when the plan doesn't say
  TAPER_MIN: 3,
  TAPER_MAX: 21,
  TAPER_DIP: 0.08, // the share of CTL a taper gives up by race day
  MIN: 5,
  MAX: 180,
  ON_PATH: 1,      // within this of the path counts as on it
}

const days = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)
const round1 = n => Math.round(n * 10) / 10

// The taper's length from the plan: from the Monday of its first Taper or Race week phase to
// the race, else TAPER_DAYS. phases: [{ name, startWeek }]; planStart: week 1's Monday.
export function taperDays({ phases = [], planStart, raceDate }) {
  const weeks = phases.filter(p => /taper|race/i.test(p.name ?? '')).map(p => p.startWeek).filter(Number.isFinite)
  if (!weeks.length || !planStart || !raceDate) return CTL_PATH.TAPER_DAYS
  const n = days(addDays(planStart, (Math.min(...weeks) - 1) * 7), raceDate)
  return Math.min(CTL_PATH.TAPER_MAX, Math.max(CTL_PATH.TAPER_MIN, n))
}

// The weeks of building before the taper.
const buildWeeks = (from, raceDate, taper) => Math.max(0, days(from, raceDate) - taper) / 7

// A target to suggest: today's CTL + SAFE_RAMP a week of building, whole number, in range.
// null without today's CTL or with the race already here.
export function suggestTarget({ ctl, today, raceDate, taper = CTL_PATH.TAPER_DAYS }) {
  if (ctl == null || !raceDate || raceDate <= today) return null
  const t = Math.round(ctl + CTL_PATH.SAFE_RAMP * buildWeeks(today, raceDate, taper))
  return Math.min(CTL_PATH.MAX, Math.max(CTL_PATH.MIN, t))
}

// The saved path: { startDate, startCtl, target, peakDate, raceDate, raceCtl }, or null when it
// can't be drawn (no CTL today, no race ahead, a target out of range).
export function ctlPath({ ctl, today, target, raceDate, taper = CTL_PATH.TAPER_DAYS }) {
  const t = Number(target)
  if (ctl == null || !raceDate || raceDate <= today || !Number.isFinite(t) || t < CTL_PATH.MIN || t > CTL_PATH.MAX) return null
  const total = days(today, raceDate)
  const taperLen = Math.min(taper, Math.max(0, total - 7)) // at least a week of building
  return {
    startDate: today, startCtl: round1(ctl), target: Math.round(t),
    peakDate: addDays(raceDate, -taperLen), raceDate, raceCtl: round1(t * (1 - CTL_PATH.TAPER_DIP)),
  }
}

// A saved path checked (it comes back from the database): the same shape, or null.
export function cleanPath(p) {
  if (!p || typeof p !== 'object') return null
  const iso = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  const num = v => typeof v === 'number' && Number.isFinite(v)
  if (![p.startDate, p.peakDate, p.raceDate].every(iso) || ![p.startCtl, p.target, p.raceCtl].every(num)) return null
  if (!(p.startDate <= p.peakDate && p.peakDate <= p.raceDate)) return null
  return { startDate: p.startDate, startCtl: p.startCtl, target: p.target, peakDate: p.peakDate, raceDate: p.raceDate, raceCtl: p.raceCtl }
}

// The path's CTL on `date`, or null outside it.
export function pathOn(path, date) {
  if (!path || date < path.startDate || date > path.raceDate) return null
  const along = (a, b, from, to) => (b === a ? to : from + (to - from) * (days(a, date) / days(a, b)))
  return round1(date <= path.peakDate
    ? along(path.startDate, path.peakDate, path.startCtl, path.target)
    : along(path.peakDate, path.raceDate, path.target, path.raceCtl))
}

// How steep the build is: CTL a week, and 'down' (below today's), 'ok', 'ambitious' (over
// SAFE_RAMP) or 'steep' (over STEEP_RAMP), with a sentence.
export function rampCheck(path) {
  if (!path) return null
  const weeks = days(path.startDate, path.peakDate) / 7
  const ramp = weeks > 0 ? round1((path.target - path.startCtl) / weeks) : 0
  const sign = ramp > 0 ? '+' : ''
  if (ramp < 0) return { ramp, level: 'down', text: `${sign}${ramp} CTL a week: below today's fitness. Fine for a lighter block, not a build.` }
  if (ramp > CTL_PATH.STEEP_RAMP) return { ramp, level: 'steep', text: `${sign}${ramp} CTL a week is too steep: over ${CTL_PATH.STEEP_RAMP} a week risks injury, illness and burnout. Lower the target or race later.` }
  if (ramp > CTL_PATH.SAFE_RAMP) return { ramp, level: 'ambitious', text: `${sign}${ramp} CTL a week is ambitious: doable for a short build if you recover well.` }
  return { ramp, level: 'ok', text: `${sign}${ramp} CTL a week: a steady build.` }
}

// Today's CTL against the path → { path, ctl, gap, text: '4 above path' | '3 below path' |
// 'on path' }, or null without a path that day or without a CTL.
export function pathGap(path, date, ctl) {
  const p = pathOn(path, date)
  if (p == null || ctl == null) return null
  const gap = Math.round(ctl - p)
  const text = Math.abs(ctl - p) < CTL_PATH.ON_PATH ? 'on path' : `${Math.abs(gap)} ${gap > 0 ? 'above' : 'below'} path`
  return { path: Math.round(p), ctl: Math.round(ctl), gap, text }
}

// One point a day for a chart: [{ date, path }] from `from` to `to`, inside the path.
export function pathPoints(path, from, to) {
  if (!path) return []
  const out = []
  for (let d = from < path.startDate ? path.startDate : from; d <= to && d <= path.raceDate; d = addDays(d, 1)) out.push({ date: d, path: pathOn(path, d) })
  return out
}
