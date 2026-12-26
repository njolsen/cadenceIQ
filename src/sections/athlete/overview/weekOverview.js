// Overview v3 (CIQ-234): the week at a glance. Pure summaries for the page's header, its three
// cards (Fitness, This week's purpose, Body status) and the today
// bar. Each card answers in a few words and keeps the numbers for its Details dropdown.
// Every summary works without a wearable, a plan or an FTP: it says what's missing and the
// one step that fills it (state 'none' / 'baseline'), never a blank chart.
// The card stories (CIQ-235 to CIQ-241) refine the rules behind each answer.

import { morningScore, morningLow } from './morningCheckIn.js'
import { SCORE_GOOD, SCORE_MEDIUM } from './readiness'
import { addDays, pmcSeries } from '../../../lib/pmc'
import { loadEstimates, estimateText, estimateHint } from '../../../lib/tss'
import { nextRace } from '../../../lib/races'
import { workoutSegments } from '../calendar/workout-builder/workoutMath'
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

// fitnessSummary({ rides, day, seasonWeek, hasPlan }) → { state: 'none' | 'baseline' | 'ok', answer, sub,
//   ctl, change, points: [{ date, ctl }] (weekly, 8 weeks to day), details: [string], rideDays,
//   estimated }
// Fitness is CTL, the 42-day average of daily load (lib/pmc.js), from each ride's est_tss:
// measured from power with an FTP, else estimated from the ride's time (lib/tss.js). When any
// of the last 6 weeks' load is estimated, the card says so. seasonWeek: the plan's week holding
// the day | null; in an easier, taper, race, recovery or transition week a dip is as planned.
// No rides yet (CIQ-242): with a plan, fitness is 'Building your baseline' (it starts with the
// first rides); with nothing at all, 'No rides yet'. Either way the card's one step is to
// connect where the rider rides (rideDays 0).
export function fitnessSummary({ rides = [], day, seasonWeek = null, hasPlan = false }) {
  const first = rides.reduce((m, r) => (r.date && r.date <= day && (!m || r.date < m) ? r.date : m), null)
  const rideDays = new Set(rides.filter(r => r.date && r.date <= day).map(r => r.date)).size
  if (!first && hasPlan) {
    return { state: 'baseline', answer: 'Building your baseline', sub: 'Your fitness starts with your first rides', rideDays: 0, points: [], details: [] }
  }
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
  const answer = change >= FITNESS_STEP ? 'Rising' : dip ? (plannedDip(seasonWeek) ? 'Dipping, as planned' : 'Dipping') : 'Holding steady'
  const from = addDays(day, -41)
  const counts = loadEstimates(rides.filter(r => r.date >= from && r.date <= day))
  const estimated = counts.hr + counts.time > 0
  const signed = `${change > 0 ? '+' : ''}${change}`
  return {
    state: 'ok', answer, sub: `Fitness ${Math.round(ctl)} · ${signed} this week${estimated ? ' · estimated' : ''}`,
    ctl: Math.round(ctl), change, points, rideDays, estimated,
    details: [
      'Fitness is your average daily training load over the last 6 weeks.',
      `Today ${Math.round(ctl)}, ${signed} on a week ago, ${Math.round(points[0].ctl)} eight weeks ago.`,
      ...(dip && plannedDip(seasonWeek) ? ['Your plan eases off this week, so a dip is expected: it lets the work sink in.'] : []),
      ...(estimated ? [estimateText(counts), ...(estimateHint(counts) ? [estimateHint(counts)] : [])] : []),
    ],
  }
}

// A week at or under this share of the week before it is a recovery week (CIQ-236), for plans
// that ease off inside a block without naming it.
export const RECOVERY_SHARE = 0.8
// Bars on the this-week card: at most this many weeks of the block, around this week.
export const BLOCK_BARS = 8
// Weeks listed under Coming up on that card.
export const UPCOMING_WEEKS = 3

// What a week is for (CIQ-236): 'Recovery', 'Taper', 'Race week', or for a loading week
// 'Peak volume' (bigger than every other week of its block; a tie is 'Building') / 'Building'. week: a season week
// (seasonPlan() / planSeason() shape); block: that block's weeks; prev: the week before | null;
// load(w): the week's planned load (its TSS target, else its planned hours).
export function weekType(week, { block = [week], prev = null, load = w => w.tss } = {}) {
  if (!week) return null
  if (week.phase === 'race') return 'Race week'
  if (week.phase === 'taper') return 'Taper'
  if (week.easeOff || week.phase === 'recovery' || week.phase === 'transition') return 'Recovery'
  const mine = load(week)
  const before = prev ? load(prev) : null
  if (mine != null && before != null && mine <= before * RECOVERY_SHARE) return 'Recovery'
  const others = block.filter(w => w !== week).map(load).filter(v => v != null)
  if (mine != null && others.length && mine > Math.max(...others)) return 'Peak volume'
  return 'Building'
}

// A key session's purpose in a few words, from its kind and zones (plannedWorkout()) and its
// hardest effort as a share of FTP (top; under SWEET_SPOT_TOP a Z4 session is sweet spot).
export const SWEET_SPOT_TOP = 0.95
export function sessionPurpose(info, top = null) {
  if (info.zones?.includes('Z5+')) return 'VO2 work: raises your ceiling'
  if (info.zones?.includes('Z4') && top != null && top < SWEET_SPOT_TOP) return 'sweet spot: a lot of work near threshold'
  if (info.kind === 'hard' || info.zones?.includes('Z4')) return 'threshold work: lifts the power you can hold'
  if (info.kind === 'long') return 'long ride: endurance and fuelling'
  if (info.zones?.includes('Z3')) return 'tempo: sturdier aerobic engine'
  if (info.kind === 'easy') return 'easy: lets the work sink in'
  return 'aerobic base'
}

const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// weekSummary({ strip, seasonWeeks, rides, workouts }) → { state: 'none' | 'ok', answer, sub,
//   hours: [{ label, hours, now, future, recovery }], upcoming: [{ label, type, hours }], details }
// strip: weekStrip() for this week; seasonWeeks: the plan's weeks (training plan or season plan).
// With a plan: this week's type, its hours and key days; bars for the block's weeks (ridden
// before, done + planned this week, planned ahead, a recovery week after the block added), and
// the next weeks' types and hours (hours null when unknown).
// Without one: 'No plan yet' and the last 6 weeks actually ridden.
export function weekSummary({ strip, seasonWeeks = [], rides = [], workouts = {} }) {
  const bikes = date => (workouts[date] ?? []).filter(i => i.type === 'bike')
  const plannedMin = (from, to) => {
    let m = 0
    for (let d = from; d <= to; d = addDays(d, 1)) m += bikes(d).reduce((s, i) => s + (plannedWorkout(i).minutes ?? 0), 0)
    return m
  }
  const riddenMin = (from, to) => rides.filter(r => r.date >= from && r.date <= to).reduce((s, r) => s + (r.moving_time_s || 0) / 60, 0)
  const start = strip.start
  const today = strip.days.find(d => d.today)?.date ?? start
  const thisWeekMin = riddenMin(start, addDays(today, -1)) + plannedMin(today, addDays(start, 6))
    + Math.max(0, riddenMin(today, today) - plannedMin(today, today))
  const idx = seasonWeeks.findIndex(w => w.start === start)
  const week = idx >= 0 ? seasonWeeks[idx] : null

  if (!week && !strip.planned) {
    const hours = Array.from({ length: 6 }, (_, i) => {
      const from = addDays(start, (i - 5) * 7)
      const now = i === 5
      return { label: now ? 'Now' : shortDate(from), hours: round1(riddenMin(from, now ? today : addDays(from, 6)) / 60), now }
    })
    return { state: 'none', answer: 'No plan yet', sub: 'Build or upload a plan to see what each week is for', hours, upcoming: [], details: [] }
  }

  // Hours a week: ridden before this week, planned after; a target TSS without sessions yet
  // becomes hours at the rider's own TSS an hour over the last 6 weeks.
  const recent = rides.filter(r => r.date >= addDays(start, -42) && r.date < start)
  const recentMin = recent.reduce((s, r) => s + (r.moving_time_s || 0) / 60, 0)
  const tssPerHour = recentMin > 0 ? recent.reduce((s, r) => s + (r.est_tss || 0), 0) / (recentMin / 60) : null
  const hoursOf = w => {
    if (w.start < start) return riddenMin(w.start, w.end) / 60
    if (w.start === start) return thisWeekMin / 60
    const m = plannedMin(w.start, w.end)
    return m ? m / 60 : w.tss != null && tssPerHour ? w.tss / tssPerHour : null
  }
  const load = w => w.tss ?? hoursOf(w)
  const prevOf = w => seasonWeeks[seasonWeeks.indexOf(w) - 1] ?? null
  // The run of weeks with the same label that holds week i.
  const blockOf = i => {
    let lo = i, hi = i
    while (lo > 0 && seasonWeeks[lo - 1].label === seasonWeeks[i].label) lo--
    while (hi < seasonWeeks.length - 1 && seasonWeeks[hi + 1].label === seasonWeeks[i].label) hi++
    return { weeks: seasonWeeks.slice(lo, hi + 1), hi }
  }

  let type = 'Your planned week', bars = [], blockWeeks = []
  if (week) {
    const { weeks, hi } = blockOf(idx)
    blockWeeks = weeks
    type = weekType(week, { block: blockWeeks, prev: prevOf(week), load })
    const after = seasonWeeks[hi + 1]
    const shown = [...blockWeeks]
    if (after && weekType(after, { block: [after], prev: seasonWeeks[hi], load }) === 'Recovery') shown.push(after)
    const at = shown.indexOf(week)
    const from = Math.max(0, Math.min(at - (BLOCK_BARS - 3), shown.length - BLOCK_BARS))
    bars = shown.slice(from, from + BLOCK_BARS).map(w => {
      const recovery = weekType(w, { block: blockWeeks, prev: prevOf(w), load }) === 'Recovery'
      const h = hoursOf(w)
      return {
        label: recovery && w.start > start ? 'R' : `W${blockWeeks.includes(w) ? w.blockWeek ?? blockWeeks.indexOf(w) + 1 : 1}`,
        hours: h == null ? 0 : round1(h), now: w === week, future: w.start > start, recovery,
      }
    })
  } else {
    bars = Array.from({ length: 6 }, (_, i) => {
      const from = addDays(start, (i - 5) * 7)
      const now = i === 5
      return { label: now ? 'Now' : shortDate(from), hours: round1((now ? thisWeekMin : riddenMin(from, addDays(from, 6))) / 60), now }
    })
  }

  const keys = strip.days.filter(d => d.key && d.planned)
  const keyLine = `${keys.length} key day${keys.length === 1 ? '' : 's'}`
  const lighter = strip.days.filter(d => !d.past && !d.race && (!d.planned || d.kind === 'easy' || d.kind === 'rest')).map(d => d.dow)
  // The next weeks: the plan's, else weeks that already hold planned sessions.
  const ahead = seasonWeeks.length
    ? seasonWeeks.filter(w => w.start > start).slice(0, UPCOMING_WEEKS).map(w => ({
      start: w.start, hours: hoursOf(w), type: weekType(w, { block: blockOf(seasonWeeks.indexOf(w)).weeks, prev: prevOf(w), load }),
    }))
    : Array.from({ length: UPCOMING_WEEKS }, (_, i) => addDays(start, (i + 1) * 7))
      .map(from => ({ start: from, hours: plannedMin(from, addDays(from, 6)) / 60, type: 'Planned' }))
      .filter(w => w.hours > 0)
  const upcoming = ahead.map(w => ({
    label: w.start === addDays(start, 7) ? 'Next week' : shortDate(w.start),
    type: w.type, hours: w.hours == null ? null : round1(w.hours),
  }))
  const blockLine = week && blockWeeks.length > 1 ? ` · week ${blockWeeks.indexOf(week) + 1} of ${blockWeeks.length} of ${week.label}` : ''
  // Hours done so far, so the card moves through the week: of the week's hours (ridden plus
  // still planned) when it has sessions, else just what's ridden.
  const done = minutesText(Math.round(riddenMin(start, today)))
  const hoursLine = plannedMin(start, addDays(start, 6))
    ? `${done} of ${minutesText(Math.round(thisWeekMin))} done`
    : `${done} ridden so far`
  return {
    state: 'ok', answer: type,
    sub: `${hoursLine}${strip.planned ? ` · ${keyLine}` : ''}`,
    hours: bars,
    upcoming,
    details: [
      ...(week?.focus ? [`${week.focus}${blockLine}.`] : []),
      ...keys.map(d => {
        const item = bikes(d.date)[0]
        const top = item ? Math.max(0, ...workoutSegments(item.blocks).filter(g => g.dur >= 3).map(g => g.v)) : null
        return `${d.dow}: ${d.label}${d.sub ? ` (${d.sub})` : ''}${item ? `, ${sessionPurpose(plannedWorkout(item), top || null)}` : ''}`
      }),
      ...(lighter.length ? [`Lighter: ${lighter.join(', ')}`] : []),
      ...(!upcoming.length && strip.nextWeek ? [strip.nextWeek] : []),
    ],
  }
}

// How heavy a check-in's answers are (CIQ-239): 0 fine … 3 can't train, per item; a day takes
// its heaviest. A day counts as a check-in when something other than none was answered.
export const CHECK_WEIGHT = {
  stress: { mild: 1, moderate: 2, severe: 3 },
  illness: { mild: 2, sick: 3, severe: 3 },
  injury: { minor: 2, severe: 3, major: 3 },
}
const CHECK_WORDS = {
  stress: { mild: 'Mild stress', moderate: 'Stress is up', severe: 'Stress is high' },
  illness: { mild: 'A head cold', sick: 'You are sick', severe: 'You are very sick' },
  injury: { minor: 'A minor injury', severe: "An injury that stops training", major: "An injury that stops training" },
}
const DOW_SHORT = date => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

// The morning check-in's score (CIQ-240) as a weight: red 2, yellow 1, green 0.
const morningWeight = d => {
  const score = morningScore(d?.morning)
  return score == null ? null : score < SCORE_MEDIUM ? 2 : score < SCORE_GOOD ? 1 : 0
}

export function checkLevel(d) {
  return Math.max(0, morningWeight(d) ?? 0, ...Object.keys(CHECK_WEIGHT).map(k => CHECK_WEIGHT[k][d?.[k]] ?? 0))
}

// Did the rider say anything that day: a morning check-in, or stress / illness / injury.
const answered = d => !!d && (morningScore(d.morning) != null || checkLevel(d) > 0)

// Without a wearable: the answer from the last 7 days' check-ins. Needs recovery = a day that
// stops training in the last 3, or 3+ heavy days (level 2+); Some fatigue = any heavy day or
// 3+ light ones; else Well recovered. A morning check-in (CIQ-240) counts by its score: red
// heavy, yellow light, green fine. No check-ins: ask for one.
export function checkInSummary({ checkIns = [], day }) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6))
  const byDate = Object.fromEntries(checkIns.filter(d => d?.date).map(d => [d.date, d]))
  const checks = week.map(date => ({ date, level: answered(byDate[date]) ? checkLevel(byDate[date]) : null }))
  const said = checks.filter(c => c.level != null)
  const none = { points: [], band: null, details: [], checks }
  if (!said.length) {
    return { ...none, state: 'none', answer: 'No wearable yet', sub: 'Tell us how you feel each morning, or connect a wearable' }
  }
  const heavy = said.filter(c => c.level >= 2).length
  const stopped = said.some(c => c.level >= 3 && c.date >= addDays(day, -2))
  const answer = stopped || heavy >= 3 ? 'Needs recovery' : heavy >= 1 || said.filter(c => c.level >= 1).length >= 3 ? 'Some fatigue' : 'Well recovered'
  // The one thing to name: the heaviest answer on the latest day that had one; a light day
  // names the latest day.
  const latest = [...said].sort((a, b) => b.level - a.level || b.date.localeCompare(a.date))[0]
  const d = byDate[latest.date]
  const key = Object.keys(CHECK_WEIGHT).sort((a, b) => (CHECK_WEIGHT[b][d[b]] ?? 0) - (CHECK_WEIGHT[a][d[a]] ?? 0))[0]
  const when = latest.date === day ? 'today' : `on ${DOW_SHORT(latest.date)}`
  const fromModifier = (CHECK_WEIGHT[key][d[key]] ?? 0) >= (morningWeight(d) ?? 0) && (CHECK_WEIGHT[key][d[key]] ?? 0) > 0
  const sub = fromModifier ? `${CHECK_WORDS[key][d[key]] ?? 'Something to watch'} ${when}`
    : morningLow(d.morning) ? `${morningLow(d.morning)} ${when}`
    : `You felt good ${latest.date === day ? 'this morning' : `on ${DOW_SHORT(latest.date)}`}`
  const mornings = said.filter(c => morningScore(byDate[c.date].morning) != null)
  return {
    ...none, state: 'checkin', answer, sub,
    details: [
      ...(mornings.length ? [`Mornings: ${mornings.map(c => `${DOW_SHORT(c.date)} ${morningScore(byDate[c.date].morning)}`).join(', ')}`] : []),
      ...Object.keys(CHECK_WEIGHT).map(k => {
        const days = said.filter(c => (CHECK_WEIGHT[k][byDate[c.date][k]] ?? 0) > 0).map(c => DOW_SHORT(c.date))
        const name = { stress: 'Stress', illness: 'Illness', injury: 'Injury' }[k]
        return days.length ? `${name}: ${days.join(', ')}` : `${name}: none this week`
      }),
      'From your check-ins. A wearable adds HRV, resting heart rate and sleep.',
    ],
  }
}

// bodySummary({ recoveries, today, day }) → { state: 'none' | 'baseline' | 'ok', answer, sub,
//   points: [{ date, hrv }] (the last 7 days), band: [lo, hi] | null, details,
//   checks: [{ date, level }] (no wearable: the last 7 check-in days) }
// recoveries: { date: saved wearable day } (the last 30 days); today: today's live wearable
// day | null. HRV is read against the rider's own normal: the 30-day mean ± one SD (at least
// HRV_MIN_SPREAD).
// checkIns: the saved days (schedule_days) of the last 7 days, read only without a wearable.
// Rules only: wearable data never goes to an AI model here.
export function bodySummary({ recoveries = null, today = null, day, checkIns = [] }) {
  const all = [...Object.values(recoveries ?? {}).filter(r => r.date < day), ...(today ? [{ ...today, date: day }] : [])]
  if (!all.length) return checkInSummary({ checkIns, day })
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
  const answer = low >= 3 ? 'Needs recovery' : low >= 1 ? 'Some fatigue' : 'Well recovered'
  // The one signal that matters most: short sleep, then HRV, then resting HR (HRV first when
  // it's 3+ low days).
  const sleeps = all.map(r => r.sleep).filter(v => v != null)
  const sleepAvg = mean(sleeps)
  const sleepWeek = mean(recent.map(r => r.sleep).filter(v => v != null))
  const rhrAvg = mean(all.map(r => r.rhr).filter(v => v != null))
  const rhrWeek = mean(recent.map(r => r.rhr).filter(v => v != null))
  const signals = []
  if (sleepAvg != null && sleepWeek != null && sleepWeek < sleepAvg - 0.5) signals.push('Sleep is running short')
  // When HRV is what makes it Needs recovery, that's the one to name.
  if (low) signals[low >= 3 ? 'unshift' : 'push'](`HRV under your normal on ${low} of 7 days`)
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

// todayBar({ items, choice, rides, hasPlan, connected }) → { state, name, length, workout, tss }
// The today bar (CIQ-234, states CIQ-241), first match wins:
//   ridden: a ride saved today (the longest, with the day's TSS);
//   planned: today's planned ride, or the rider's pick once made (CIQ-83; a picked rest is rest);
//   rest: a planned Rest day;
//   empty: nothing connected and no rides at all (Connect where you ride);
//   none: 'No ride planned' (Build my plan without a plan, else Open calendar: `hasPlan`).
// items: today's calendar items; rides: today's rides (moving_time_s, est_tss, name).
export function todayBar({ items = [], choice = null, rides = [], hasPlan = false, connected = true }) {
  if (rides.length) {
    const longest = rides.reduce((a, r) => ((r.moving_time_s || 0) > (a.moving_time_s || 0) ? r : a))
    const seconds = rides.reduce((s, r) => s + (r.moving_time_s || 0), 0)
    const tss = Math.round(rides.reduce((s, r) => s + (r.est_tss || 0), 0))
    return { state: 'ridden', name: longest.name || 'Ride', length: seconds ? minutesText(Math.round(seconds / 60)) : null, tss: tss || null, workout: null, rides: rides.length }
  }
  // A rest picked in place of the plan (Easier on a hard day can be a day off).
  if (choice && choice.option !== 'plan' && !choice.workoutId && choice.kind === 'rest') return { state: 'rest', name: choice.label || 'Rest day', length: null, workout: null, picked: true }
  const bike = (choice?.workoutId && items.find(i => i.id === choice.workoutId)) || items.find(i => i.type === 'bike')
  if (bike) {
    const { minutes } = plannedWorkout(bike)
    return { state: 'planned', name: bike.name || 'Planned ride', length: minutes ? minutesText(minutes) : null, workout: bike, picked: Boolean(choice?.workoutId && bike.id === choice.workoutId) }
  }
  if (items.some(i => i.type === 'rest')) return { state: 'rest', name: 'Rest day', length: null, workout: null }
  if (!connected) return { state: 'empty', name: 'Nothing connected yet', length: null, workout: null }
  return { state: 'none', name: 'No ride planned', length: null, workout: null, hasPlan }
}
