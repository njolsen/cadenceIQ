// The plan around time off (CIQ-182). Pure, no React, no AI, so it works on every tier.
//
// The uploaded or built plan stays as written (the `workouts` rows are never changed): this
// works out, from the time off saved with a day (timeOff.js, CIQ-181), what the plan looks
// like now, and every screen that reads the plan reads that. Undo = `undone` on the saved
// record, and the plan is back as written.
//
//   off     no training: bike and gym sessions are cleared (PT and mobility stay, CIQ-214).
//   easy    easy riding only: a bike session becomes an easy spin (60 min at most).
//   steady  intensity coming back: a hard or long session becomes an endurance ride (90 min at most).
//
// After time off the bike comes an ease-back stretch: half the days missed (up to a week),
// the first half of it easy, the rest steady; then the plan rejoins as written. A missed key
// session moves to the first free day after that, if one fits before the next race or the end
// of its plan block; otherwise it's dropped with a note. Races are never moved: one inside the
// time off or soon after is called out, and the rider says keep or skip.

import { addDays } from '../../../lib/pmc'
import { asWorkout } from './planVariants'
import { plannedWorkout } from './todayPlan'
import { timeOffEnd } from './timeOff'

export const EASE_SHARE = 0.5      // ease-back days per day off the bike
export const EASE_MAX = 7          // the most ease-back days
export const EASY_MAX_MIN = 60     // an easy day's ride
export const STEADY_MAX_MIN = 90   // a steady day's ride
export const RACE_SOON = 7         // a race this many days after the ease-back is still called out
export const NO_BLOCK_DAYS = 14    // without plan blocks, a key session can move this far past the ease-back

const RANK = { off: 3, easy: 2, steady: 1 }
const days = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5)
const floor15 = m => Math.floor(m / 15) * 15

// Every saved time off, from the days loaded (oldest first). A newer one of the same kind that
// starts inside an earlier one replaces it from that day (the rider asked again).
// → [{ kind, from, end, mode, record, easeDays, easeEnd }]
export function episodesFrom(savedDays = []) {
  const all = []
  for (const d of savedDays) {
    for (const [kind, rec] of Object.entries(d?.timeOff ?? {})) {
      if (!rec?.days) continue
      all.push({ kind, record: { ...rec, from: rec.from ?? d.date } })
    }
  }
  all.sort((a, b) => a.record.from.localeCompare(b.record.from))
  const out = []
  for (const { kind, record } of all) {
    const from = record.from
    let end = timeOffEnd(record)
    if (!end || end < from) continue
    const earlier = out.findLast(e => e.kind === kind)
    if (earlier && earlier.end >= from) {
      earlier.end = addDays(from, -1)
      Object.assign(earlier, ease(earlier))
      if (earlier.end < earlier.from) out.splice(out.indexOf(earlier), 1)
    }
    out.push({ kind, from, end, mode: record.mode ?? 'off', record, ...ease({ from, end, mode: record.mode }) })
  }
  return out
}

// Half the days off the bike, up to a week, after time off with no training.
function ease({ from, end, mode }) {
  const n = mode === 'easy' ? 0 : Math.min(EASE_MAX, Math.ceil((days(from, end) + 1) * EASE_SHARE))
  return { easeDays: n, easeEnd: addDays(end, n) }
}

// What one time off means for a date. → 'off' | 'easy' | 'steady' | null
export function statusOn(ep, date) {
  if (date < ep.from || date > ep.easeEnd) return null
  if (date <= ep.end) return ep.mode === 'easy' ? 'easy' : 'off'
  return days(ep.end, date) <= Math.ceil(ep.easeDays / 2) ? 'easy' : 'steady'
}

// The strictest status for a date across the time off in force (Undo leaves one out).
// → { status, episode } | null
export function dayStatus(episodes, date) {
  let best = null
  for (const ep of episodes) {
    if (ep.record.undone) continue
    const s = statusOn(ep, date)
    if (s && (!best || RANK[s] > RANK[best.status])) best = { status: s, episode: ep }
  }
  return best
}

// Today's ease-back limit for today's choices: the highest step (todayOptions.js) and why.
export function choiceLimit(status) {
  if (status === 'easy') return { max: 1, why: 'Easing back after time off: an easy spin is as far as today goes.' }
  if (status === 'steady') return { max: 2, why: 'Easing back after time off: steady riding, no intervals yet.' }
  return null
}

let seq = 0
const blk = (type, durationMin, ftpPct) => ({ id: `ease-${++seq}`, type, durationMin, ftpPct })

// A bike session for an easy or steady day, or null to keep it as planned.
export function easedSession(item, status) {
  const info = plannedWorkout(item)
  const minutes = info.minutes ?? EASY_MAX_MIN
  const base = { id: item.id, ...(item.planId ? { planId: item.planId } : {}) }
  if (status === 'easy') {
    const m = Math.max(30, floor15(Math.min(minutes, EASY_MAX_MIN)))
    const w = asWorkout('Easy spin', [blk('recovery', m, 60)])
    return { ...base, ...w, adjusted: { status, was: item.name } }
  }
  if (info.kind === 'hard' || info.kind === 'long' || minutes > STEADY_MAX_MIN) {
    const m = Math.max(45, floor15(Math.min(minutes, STEADY_MAX_MIN)))
    const w = asWorkout('Endurance ride', [blk('warmup', 10, 55), blk('recovery', m - 20, 70), blk('cooldown', 10, 50)])
    return { ...base, ...w, adjusted: { status, was: item.name } }
  }
  return null
}

// The end of the training plan's block (phase) holding a date, or of the plan; null without phases.
export function blockEnd(plan, date) {
  if (!plan?.startDate || !plan.phases?.length) return null
  const week = Math.floor(days(plan.startDate, date) / 7) + 1
  const phase = plan.phases.find(p => week >= p.startWeek && week <= p.endWeek)
  return phase ? { date: addDays(plan.startDate, phase.endWeek * 7 - 1), name: phase.name } : null
}

const isBike = i => i.type === 'bike'
const raceOn = (races, d) => races.some(r => r.date === d)

// The plan as it stands around time off.
// workouts: { date: [items] } as written; episodes: episodesFrom(); races: [{ id, name, date, priority }];
// trainingPlan: the active plan (blocks for moving key sessions); today: 'YYYY-MM-DD'.
// → { workouts (adjusted), changes: [{ date, type: 'cleared' | 'eased' | 'moved' | 'dropped', item, to?, eased?, note?, episode }],
//     status: { date: 'off' | 'easy' | 'steady' }, races: [{ race, episode, when: 'off' | 'easing' | 'after', choice }] }
export function adjustPlan({ workouts = {}, episodes = [], races = [], trainingPlan = null, today }) {
  const live = episodes.filter(ep => !ep.record.undone)
  const out = { ...workouts }
  const changes = []
  const status = {}
  const missed = []
  const dates = new Set()
  for (const ep of live) for (let d = ep.from; d <= ep.easeEnd; d = addDays(d, 1)) dates.add(d)

  for (const date of [...dates].sort()) {
    const ds = dayStatus(live, date)
    status[date] = ds.status
    const items = workouts[date]
    if (!items?.length) continue
    const next = []
    for (const item of items) {
      if (ds.status === 'off' && (isBike(item) || item.type === 'gym')) {
        changes.push({ date, type: 'cleared', item, episode: ds.episode })
        if (item.keySession) missed.push({ date, item, episode: ds.episode })
        continue
      }
      const eased = isBike(item) && ds.status !== 'off' ? easedSession(item, ds.status) : null
      if (eased) {
        changes.push({ date, type: 'eased', item, eased, episode: ds.episode })
        if (item.keySession) missed.push({ date, item, episode: ds.episode })
        next.push(eased)
      } else next.push(item)
    }
    out[date] = next
  }

  // Races: never moved, only called out (with the rider's keep / skip).
  const callouts = []
  for (const ep of live) {
    for (const race of races) {
      if (race.date < today || race.date < ep.from || race.date > addDays(ep.easeEnd, RACE_SOON)) continue
      if (callouts.some(c => c.race.id === race.id)) continue
      const when = race.date <= ep.end ? 'off' : race.date <= ep.easeEnd ? 'easing' : 'after'
      callouts.push({ race, episode: ep, when, choice: ep.record.races?.[race.id] ?? null })
    }
  }
  const skipped = new Set(callouts.filter(c => c.choice === 'skip').map(c => c.race.id))

  // Missed key sessions: the first free day after the ease-back that fits, else dropped.
  // A race the rider is skipping doesn't hold one back.
  const racing = races.filter(r => !skipped.has(r.id))
  for (const m of missed) {
    const start = [addDays(m.episode.easeEnd, 1), today].sort()[1]
    const block = blockEnd(trainingPlan, m.date)
    const race = racing.filter(r => r.date >= start).sort((a, b) => a.date.localeCompare(b.date))[0]
    const limits = [
      block && { date: block.date, why: `the end of ${block.name}` },
      race && { date: addDays(race.date, -2), why: race.name },
      !block && { date: addDays(m.episode.easeEnd, NO_BLOCK_DAYS), why: `${NO_BLOCK_DAYS} days after you're back` },
    ].filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))
    const limit = limits[0]
    let to = null
    for (let d = start; d <= limit.date; d = addDays(d, 1)) {
      const key = x => (out[x] ?? []).some(i => i.keySession)
      if ((out[d] ?? []).some(isBike) || raceOn(racing, d) || raceOn(racing, addDays(d, 1)) || key(addDays(d, -1)) || key(addDays(d, 1))) continue
      to = d
      break
    }
    const item = m.item
    if (to) {
      out[to] = [...(out[to] ?? []), { ...item, id: `moved-${item.id}`, adjusted: { status: 'moved', from: m.date } }]
      changes.push({ date: m.date, type: 'moved', item, to, episode: m.episode })
    } else {
      changes.push({ date: m.date, type: 'dropped', item, note: `No free day for it before ${limit.why}.`, episode: m.episode })
    }
  }
  changes.sort((a, b) => a.date.localeCompare(b.date))
  return { workouts: out, changes, status, races: callouts }
}

// The time off to show today: started, and not yet through its ease-back (undone ones too).
export const currentEpisodes = (episodes, today) => episodes.filter(ep => ep.from <= today && ep.easeEnd >= today)

export const STATUS_LABEL = { off: 'Time off', easy: 'Easing back: easy', steady: 'Easing back: steady' }

// What the calendar marks on each date (it shows the plan as written, CIQ-182):
// → { date: { status, cleared: [item ids], eased: { id: the eased session }, movedIn: [names] } }
export function calendarNotes({ changes = [], status = {} }) {
  const out = {}
  const at = d => (out[d] ??= { status: status[d] ?? null, cleared: [], eased: {}, movedIn: [] })
  Object.keys(status).forEach(at)
  for (const c of changes) {
    if (c.type === 'cleared') at(c.date).cleared.push(c.item.id)
    if (c.type === 'eased') at(c.date).eased[c.item.id] = c.eased
    if (c.type === 'moved') at(c.to).movedIn.push(c.item.name)
  }
  return out
}
