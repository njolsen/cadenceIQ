// The weekly review (CIQ-74): one Monday-to-Sunday week of the journal (CIQ-19) added up, so
// the rider can adjust the coming week. Pure: WeeklyReview.jsx passes in the journal rows
// (buildJournal()) and every loaded ride. These numbers are the rider's own and use every
// ride, Strava's included; only the coach's written review (server/coachReview.cjs) leaves
// Strava out.

import { addDays, pmcSeries } from '../../lib/pmc'
import { weekStart } from '../athlete/overview/recap'
import { actualDay } from './journal'

// How far back the coach writes a review (server/coachReview.cjs REVIEW_WEEKS).
export const REVIEW_WEEKS = 8

const mean = xs => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)
const round1 = v => Math.round(v * 10) / 10

// The week shown first: the last finished one (the Monday before this week's).
export const defaultWeek = today => addDays(weekStart(today), -7)

// Whether the coach may write a review of the week starting `start` (finished, recent).
export function canReview(start, today) {
  const thisWeek = weekStart(today)
  return start < thisWeek && start >= addDays(thisWeek, -7 * REVIEW_WEEKS)
}

// rides in [start, end] → { count, seconds, tss, tssEstimated }
function totals(rides) {
  return {
    count: rides.length,
    seconds: rides.reduce((s, r) => s + (r.moving_time_s || 0), 0),
    tss: Math.round(rides.reduce((s, r) => s + (r.est_tss || 0), 0)),
    tssEstimated: rides.some(r => r.tss_estimated),
  }
}
const ridesIn = (rides, start, end) => rides.filter(r => r.date >= start && r.date <= end)

// One week → {
//   start, end, finished, inProgress,
//   days: [{ date, kind, tss, seconds, adherence | null, recovery | null, future }] Monday first,
//   training: { count, seconds, tss, tssEstimated, rideDays, hardDays, prevTss },
//   advice: { logged, followed, easier, harder, followedPct },  (today left out, like the journal)
//   recovery: { avg, days },
//   fitness: { ctlBefore, ctl, change, tsb } | null
// }
export function weekReview({ rows = [], rides = [], start, today }) {
  const end = addDays(start, 6)
  const rowBy = Object.fromEntries(rows.map(r => [r.date, r]))
  const week = ridesIn(rides, start, end)

  const days = []
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i)
    const actual = actualDay(ridesIn(week, date, date))
    const row = rowBy[date]
    days.push({
      date, kind: actual.kind, tss: Math.round(actual.tss), seconds: actual.seconds,
      adherence: date !== today ? row?.adherence ?? null : null,
      recovery: row?.recovery ?? null,
      future: date > today,
    })
  }

  const counted = days.filter(d => d.adherence)
  const by = k => counted.filter(d => d.adherence === k).length
  const recoveries = days.map(d => d.recovery).filter(v => v != null)

  const series = pmcSeries(rides, end < today ? end : today)
  const at = date => series.find(d => d.date === date) ?? null
  const before = at(addDays(start, -1))
  const last = at(end < today ? end : today)

  return {
    start, end,
    finished: end < today,
    inProgress: start <= today && today <= end,
    days,
    training: {
      ...totals(week),
      rideDays: days.filter(d => d.seconds > 0).length,
      hardDays: days.filter(d => d.kind === 'hard').length,
      prevTss: Math.round(ridesIn(rides, addDays(start, -7), addDays(start, -1)).reduce((s, r) => s + (r.est_tss || 0), 0)),
    },
    advice: {
      logged: counted.length, followed: by('followed'), easier: by('easier'), harder: by('harder'),
      followedPct: counted.length ? Math.round((by('followed') / counted.length) * 100) : null,
    },
    recovery: { avg: mean(recoveries), days: recoveries.length },
    fitness: last ? {
      ctlBefore: before ? round1(before.ctl) : 0,
      ctl: round1(last.ctl),
      change: round1(last.ctl - (before?.ctl ?? 0)),
      tsb: round1(last.tsb),
    } : null,
  }
}

// 'Dec 1 – 7' or 'Nov 30 – Dec 6'
export function weekLabel(start) {
  const end = addDays(start, 6)
  const md = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return start.slice(0, 7) === end.slice(0, 7) ? `${md(start)} – ${Number(end.slice(8))}` : `${md(start)} – ${md(end)}`
}
