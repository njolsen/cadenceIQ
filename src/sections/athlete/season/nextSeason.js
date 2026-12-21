// Starting the next season when this one ends (CIQ-144). Pure.
//
// From 4 weeks before a season's end, the calendar offers Set up next season: dates from the
// day after this season for the same length, the season plan's settings carried over (the usual
// week refreshed from the last 6 weeks of rides, block lengths kept, week edits dropped: they
// were for the old weeks) and the races already saved after the old end. The old season stays
// a row of its own with its races; the new one becomes the one shown.

import { addDays } from '../../../lib/pmc'

export const NEXT_SEASON_DAYS = 28

const dayCount = (start, end) => Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1

// Is it time to offer the next season? From 4 weeks before the end, and any time after it, but
// not while an A race of this season is still ahead (setting up the next one shows it instead,
// so the race's taper would go).
export function nextSeasonDue(season, today, races = []) {
  if (!season?.start || !season?.end || today < addDays(season.end, -NEXT_SEASON_DAYS)) return false
  return !(races ?? []).some(r => r.priority === 'A Race' && r.date >= today && r.date >= season.start && r.date <= season.end)
}

// The proposed next season: { start, end, plan, races, usualFrom: 'rides' | 'old' | null }.
// usual: usualWeek() from the rides (null without 2 ridden weeks), then the old plan's.
export function proposeNextSeason(season, races, usual) {
  if (!season?.start || !season?.end) return null
  const start = addDays(season.end, 1)
  const end = addDays(start, dayCount(season.start, season.end) - 1)
  const old = season.plan ?? {}
  const plan = {}
  for (const key of ['buildWeeks', 'peakWeeks', 'taperWeeks']) if (old[key] != null) plan[key] = old[key]
  const weekly = usual ?? old.weeklyTss ?? null
  if (weekly != null) plan.weeklyTss = weekly
  return {
    start, end, plan,
    usualFrom: usual != null ? 'rides' : old.weeklyTss != null ? 'old' : null,
    races: (races ?? []).filter(r => r.date > season.end).sort((a, b) => a.date.localeCompare(b.date)),
  }
}

// Which saved season to show: the latest that has started or starts within the offer's window
// (so a next season set up before the old one ends takes over at once), else the latest.
// rows: { start, end } newest end first. → { shown, past: seasons that ended before it started }
export function pickSeason(rows, today) {
  const horizon = addDays(today, NEXT_SEASON_DAYS + 1)
  const shown = rows.find(s => s.start <= horizon) ?? rows[0] ?? null
  const past = shown ? rows.filter(s => s !== shown && s.end < shown.start) : []
  return { shown, past }
}
