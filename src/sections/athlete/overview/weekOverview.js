// Overview v3 (CIQ-234): the week at a glance. Pure summaries for the page's header, its three
// cards (am I getting fitter, what is this week for, how is my body taking it) and the today
// bar. Each card answers in a few words and keeps the numbers for its Details dropdown.
// Every summary works without a wearable, a plan or an FTP: it says what's missing and the
// one step that fills it (state 'none' / 'baseline'), never a blank chart.
// The card stories (CIQ-235 to CIQ-241) refine the rules behind each answer.

import { addDays, pmcSeries } from '../../../lib/pmc'
import { nextRace } from '../../../lib/races'
import { plannedWorkout, minutesText } from './todayPlan'

const daysBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)
const mean = xs => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)
const round1 = v => Math.round(v * 10) / 10

// How many days of rides fitness needs before it says anything (CIQ-235).
export const FITNESS_MIN_DAYS = 14
// The change in fitness over the week that counts as rising or dipping.
export const FITNESS_STEP = 1
// The narrowest normal HRV band: ± this share of the average, so a very steady rider's
// ordinary day-to-day wobble doesn't read as off normal.
export const HRV_MIN_SPREAD = 0.05

// overviewHeader({ day, seasonWeeks, races }) → { date, title, race: { name, days } | null }
// title: the plan's block and week ('Base · week 2 of 3'), else 'This week'.
export function overviewHeader({ day, seasonWeeks = [], races = [] }) {
  const week = seasonWeeks.find(w => w.start <= day && day <= w.end) ?? null
  const title = week ? `${week.label} · week ${week.blockWeek} of ${week.blockWeeks}` : 'This week'
  const race = nextRace(races, day)
  return {
    date: new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }),
    title,
    race: race ? { name: race.name, days: daysBetween(day, race.date) } : null,
  }
}

// Season-plan phases in which fitness is meant to dip (CIQ-235): a dip there reads as planned.
export const PLANNED_DIP = ['taper', 'race', 'recovery', 'transition']
const plannedDip = week => Boolean(week && (week.easeOff || PLANNED_DIP.includes(week.phase)))

// fitnessSummary({ rides, day, seasonWeek }) → { state: 'none' | 'baseline' | 'ok', answer, sub,
//   ctl, change, points: [{ date, ctl }] (weekly, 8 weeks to day), details: [string], rideDays,
//   estimated }
// Fitness is CTL, the 42-day average of daily load (lib/pmc.js), from each ride's est_tss:
// measured from power with an FTP, else estimated from the ride's time (lib/tss.js). When any
// of the last 6 weeks' load is estimated, the card says so. seasonWeek: the plan's week holding
// the day | null; in an easier, taper, race, recovery or transition week a dip is as planned.
export function fitnessSummary({ rides = [], day, seasonWeek = null }) {
  const first = rides.reduce((m, r) => (r.date && r.date <= day && (!m || r.date < m) ? r.date : m), null)
  const rideDays = new Set(rides.filter(r => r.date && r.date <= day).map(r => r.date)).size
  if (!first) {
    return { state: 'none', answer: 'No rides yet', sub: 'Connect Garmin or Zwift, or upload ride files', rideDays: 0, points: [], details: [] }
  }
  if (daysBetween(first, day) + 1 < FITNESS_MIN_DAYS) {
    return { state: 'baseline', answer: 'Building your baseline', sub: `${rideDays} ride day${rideDays === 1 ? '' : 's'} so far · ${FITNESS_MIN_DAYS} days of riding to start`, rideDays, points: [], details: [] }
  }
  const series = pmcSeries(rides, day)
  const at = date => series.find(r => r.date === date)?.ctl ?? 0
  const ctl = at(day)
  const change = round1(ctl - at(addDays(day, -7)))
  const points = Array.from({ length: 9 }, (_, i) => addDays(day, (i - 8) * 7)).map(date => ({ date, ctl: at(date) }))
  const dip = change <= -FITNESS_STEP
  const answer = change >= FITNESS_STEP ? 'Yes, rising' : dip ? (plannedDip(seasonWeek) ? 'Dipping, as planned' : 'Dipping') : 'Holding steady'
  const from = addDays(day, -41)
  const estimated = rides.some(r => r.date >= from && r.date <= day && (r.est_tss || 0) > 0 && r.tss_estimated)
  const signed = `${change > 0 ? '+' : ''}${change}`
  return {
    state: 'ok', answer, sub: `Fitness ${Math.round(ctl)} · ${signed} this week${estimated ? ' · estimated' : ''}`,
    ctl: Math.round(ctl), change, points, rideDays, estimated,
    details: [
      'Fitness is your average daily training load over the last 6 weeks.',
      `Today ${Math.round(ctl)}, ${signed} on a week ago, ${Math.round(points[0].ctl)} eight weeks ago.`,
      ...(dip && plannedDip(seasonWeek) ? ['Your plan eases off this week, so a dip is expected: it lets the work sink in.'] : []),
      ...(estimated ? ['Some rides had no power or no FTP, so their load is estimated from ride time.'] : []),
    ],
  }
}

// weekSummary({ strip, seasonWeek }) → { state: 'none' | 'ok', answer, sub, hours: [{ label, hours, now, planned }], details }
// strip: weekStrip() for the week; seasonWeek: the plan's week holding the day | null.
// hours: this week's planned (or ridden) hours with the five weeks before it, ridden.
export function weekSummary({ strip, seasonWeek = null, rides = [], workouts = {} }) {
  const minutesOn = date => {
    const items = (workouts[date] ?? []).filter(i => i.type === 'bike')
    return items.reduce((s, i) => s + (plannedWorkout(i).minutes ?? 0), 0)
  }
  const riddenMinutes = (from, to) => rides.filter(r => r.date >= from && r.date <= to).reduce((s, r) => s + (r.moving_time_s || 0) / 60, 0)
  const start = strip.start
  const thisWeek = strip.days.reduce((s, d) => s + (d.past ? riddenMinutes(d.date, d.date) : minutesOn(d.date)), 0)
  const hours = Array.from({ length: 5 }, (_, i) => {
    const from = addDays(start, (i - 5) * 7)
    return { label: `W${i + 1}`, hours: round1(riddenMinutes(from, addDays(from, 6)) / 60), now: false }
  })
  hours.push({ label: 'Now', hours: round1(thisWeek / 60), now: true, planned: strip.planned })
  const keys = strip.days.filter(d => d.key && d.planned)
  const keyLine = `${keys.length} key day${keys.length === 1 ? '' : 's'}`
  if (!seasonWeek && !strip.planned) {
    return { state: 'none', answer: 'No plan yet', sub: 'Build or upload a plan to see why each week matters', hours, details: [] }
  }
  return {
    state: 'ok',
    answer: seasonWeek ? (seasonWeek.easeOff ? 'Recovery week' : seasonWeek.label) : 'Your planned week',
    sub: `${minutesText(Math.round(thisWeek))}${strip.planned ? ` · ${keyLine}` : ''}`,
    hours,
    details: [
      ...(seasonWeek?.focus ? [seasonWeek.focus] : []),
      ...keys.map(d => `${d.dow}: ${d.label}${d.sub ? ` (${d.sub})` : ''}`),
      ...(strip.nextWeek ? [strip.nextWeek] : []),
    ],
  }
}

// bodySummary({ recoveries, today, day }) → { state: 'none' | 'baseline' | 'ok', answer, sub,
//   points: [{ date, hrv }] (the last 7 days), band: [lo, hi] | null, details }
// recoveries: { date: saved wearable day } (the last 30 days); today: today's live wearable
// day | null. HRV is read against the rider's own normal: the 30-day mean ± one SD (at least
// HRV_MIN_SPREAD).
// Rules only: wearable data never goes to an AI model here.
export function bodySummary({ recoveries = null, today = null, day }) {
  const all = [...Object.values(recoveries ?? {}).filter(r => r.date < day), ...(today ? [{ ...today, date: day }] : [])]
  if (!all.length) {
    return { state: 'none', answer: 'No wearable yet', sub: 'Connect Whoop, Oura or Garmin to see how your body is handling the load', points: [], band: null, details: [] }
  }
  const hrvs = all.map(r => r.hrv).filter(v => v != null)
  const avg = mean(hrvs)
  const sd = Math.max(HRV_MIN_SPREAD * avg, hrvs.length > 1 ? Math.sqrt(mean(hrvs.map(v => (v - avg) ** 2))) : 0)
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6))
  const byDate = Object.fromEntries(all.map(r => [r.date, r]))
  const points = week.map(date => ({ date, hrv: byDate[date]?.hrv ?? null }))
  const recent = week.map(d => byDate[d]).filter(Boolean)
  if (hrvs.length < 7) {
    return { state: 'baseline', answer: 'Learning your normal', sub: `${hrvs.length} of 7 mornings so far`, points, band: null, details: [] }
  }
  const band = [round1(avg - sd), round1(avg + sd)]
  const low = recent.filter(r => r.hrv != null && r.hrv < band[0]).length
  const answer = low >= 3 ? 'Struggling' : low >= 1 ? 'Holding up' : 'Absorbing it'
  // The one signal that matters most: short sleep, then HRV, then resting HR.
  const sleeps = all.map(r => r.sleep).filter(v => v != null)
  const sleepAvg = mean(sleeps)
  const sleepWeek = mean(recent.map(r => r.sleep).filter(v => v != null))
  const rhrAvg = mean(all.map(r => r.rhr).filter(v => v != null))
  const rhrWeek = mean(recent.map(r => r.rhr).filter(v => v != null))
  const signals = []
  if (sleepAvg != null && sleepWeek != null && sleepWeek < sleepAvg - 0.5) signals.push('Sleep is running short')
  if (low) signals.push(`HRV under your normal on ${low} of 7 days`)
  if (rhrAvg != null && rhrWeek != null && rhrWeek > rhrAvg + 3) signals.push('Resting heart rate is up')
  const fmt = (v, unit, d = 0) => (v == null ? '—' : `${d ? round1(v) : Math.round(v)}${unit}`)
  return {
    state: 'ok', answer, sub: signals[0] ?? 'Everything within your normal', points, band,
    details: [
      `HRV ${fmt(mean(recent.map(r => r.hrv).filter(v => v != null)), ' ms')} this week, normal ${band[0]}–${band[1]} ms`,
      `Resting heart rate ${fmt(rhrWeek, ' bpm')}, usually ${fmt(rhrAvg, ' bpm')}`,
      `Sleep ${fmt(sleepWeek, ' h', 1)} a night, usually ${fmt(sleepAvg, ' h', 1)}`,
    ],
  }
}

// todayBar({ items, choice }) → { state: 'planned' | 'rest' | 'none', name, length, workout }
// items: today's calendar items. The rider's pick replaces the plan once made (CIQ-83).
export function todayBar({ items = [], choice = null }) {
  const bike = (choice?.workoutId && items.find(i => i.id === choice.workoutId)) || items.find(i => i.type === 'bike')
  if (bike) {
    const { minutes } = plannedWorkout(bike)
    return { state: 'planned', name: bike.name || 'Planned ride', length: minutes ? minutesText(minutes) : null, workout: bike }
  }
  if (items.some(i => i.type === 'rest')) return { state: 'rest', name: 'Rest day', length: null, workout: null }
  return { state: 'none', name: 'No ride planned', length: null, workout: null }
}
