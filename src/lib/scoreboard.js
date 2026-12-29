// The Social scoreboard (CIQ-249, without groups since CIQ-318). Pure, worked out on read: each
// finished event with scoring segments is scored from its saved times (lib/groupScore.js) and its
// scoreboard points added up. Only finished rides count, and a rider shows only when they opted in.
import { SCORE, isFinal, previousBests, scoreRide, timeKey } from './groupScore.js'

export const seasonOf = startsAt => new Date(startsAt).getFullYear() // a season is a calendar year

export const RULES = [
  `On a group ride, each scoring segment gives ${SCORE.SEGMENT_POINTS.join(', ')} ride points to its three fastest.`,
  `Timed on every scoring segment: ${SCORE.FINISH_BONUS} more. Each segment faster than your own best on an earlier ride: ${SCORE.BEST_BONUS} more.`,
  `The ride’s top three by ride points get ${SCORE.OVERALL_POINTS.join(', ')} scoreboard points, once ${SCORE.MIN_RIDERS} riders are timed.`,
  `A ride counts once its results are final, ${SCORE.DEADLINE_H} hours after it starts.`,
  'Only group rides with scoring segments score for now.',
]

// events: [{ id, title, startsAt, segments: [{ id, voided }] }]
// times:  [{ eventId, segmentId, userId, elapsedS, startedAt }]
// removed: Set of timeKey(eventId, segmentId, userId), the times organisers took out
// optedIn: Set of rider ids who show. season: a year, or null for all time.
// → { rows: [{ userId, points, wins, place, rides: [{ eventId, title, startsAt, place, points }] }],
//     open: the rides not final yet, seasons: years with a ride, newest first }
export function buildScoreboard({ events, times, optedIn, removed = new Set(), season = null, now = Date.now() }) {
  const seasons = [...new Set([seasonOf(now), ...events.map(e => seasonOf(e.startsAt))])].sort((a, b) => b - a)
  const picked = events.filter(e => (!season || seasonOf(e.startsAt) === season) && new Date(e.startsAt).getTime() <= now)
  const byEvent = new Map()
  for (const t of times) byEvent.set(t.eventId, [...(byEvent.get(t.eventId) ?? []), t])
  const riders = new Map()

  for (const e of picked.filter(e => isFinal(e.startsAt, now))) {
    const here = byEvent.get(e.id) ?? []
    const { standings } = scoreRide({
      segments: e.segments,
      voided: e.segments.filter(s => s.voided).map(s => s.id),
      times: here,
      removed: new Set(e.segments.flatMap(s => here.filter(t => removed.has(timeKey(e.id, s.id, t.userId))).map(t => timeKey(s.id, t.userId)))),
      bests: previousBests(times, e.startsAt, removed),
    })
    for (const s of standings) {
      if (!s.scoreboard || !optedIn.has(s.userId)) continue
      const r = riders.get(s.userId) ?? { userId: s.userId, points: 0, wins: 0, rides: [] }
      r.points += s.scoreboard
      if (s.place === 1) r.wins += 1
      r.rides.push({ eventId: e.id, title: e.title, startsAt: e.startsAt, place: s.place, points: s.scoreboard })
      riders.set(s.userId, r)
    }
  }

  const sorted = [...riders.values()].sort((a, b) => b.points - a.points || b.wins - a.wins)
  let place = 0
  const rows = sorted.map((r, i) => {
    const above = sorted[i - 1]
    if (!above || above.points !== r.points || above.wins !== r.wins) place = i + 1
    return { ...r, place, rides: [...r.rides].sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt)) }
  })
  const open = picked.filter(e => !isFinal(e.startsAt, now) && byEvent.has(e.id))
  return { rows, open, seasons }
}
