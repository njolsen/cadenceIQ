// The Journal at a glance (CIQ-192): a contribution grid like GitHub's, one square per day of
// the journal, and one sentence on whether the advice was followed and whether it worked.
// Pure, and only from buildJournal() / journalStats(): no new numbers.

import { addDays } from '../../lib/pmc'

export const MIN_OUTCOME_DAYS = 5 // fewer next-morning readings than this and the averages say little

// What a square says: how the day went against the advice; with no advice saved, whether
// there was riding at all.
//   followed | easier | harder: adherence()   rode: rode, no advice saved   rest: nothing ridden
export const CELL_STATES = ['followed', 'easier', 'harder', 'rode', 'rest']

export function cellState(row) {
  if (!row) return 'rest'
  if (row.adherence) return row.adherence
  return row.actual?.kind && row.actual.kind !== 'rest' ? 'rode' : 'rest'
}

export const dayLabel = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
export const duration = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.round(s / 60)}m`)

const weekday = iso => (new Date(`${iso}T12:00:00`).getDay() + 6) % 7 // Monday 0 … Sunday 6

// journalGrid({ rows, start, today }) → weeks: [[cell | null × 7]], oldest week first, Monday
// on top, like GitHub's graph. A cell is { date, state, row, today }; days before start or
// after today are null (blank). rows: buildJournal() (any order).
export function journalGrid({ rows, start, today }) {
  const byDate = Object.fromEntries(rows.map(r => [r.date, r]))
  const weeks = []
  let date = addDays(start, -weekday(start)) // the Monday of the first week
  while (date <= today) {
    const week = []
    for (let i = 0; i < 7; i++, date = addDays(date, 1)) {
      week.push(date < start || date > today ? null : { date, state: cellState(byDate[date]), row: byDate[date] ?? null, today: date === today })
    }
    weeks.push(week)
  }
  return weeks
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// One sentence for the top of the Journal from journalStats():
// 'You followed the advice 18 of 24 days (4 easier, 2 harder); mornings after followed days
// averaged 64 recovery, after harder days 51.' The recovery part only with MIN_OUTCOME_DAYS
// readings and a followed-day average.
export function journalHeadline(stats) {
  if (!stats.logged) return 'No days scored yet: the Overview scores each morning, and the day shows up here once it is over.'
  const off = [stats.easier && `${stats.easier} easier`, stats.harder && `${stats.harder} harder`].filter(Boolean)
  let s = `You followed the advice ${stats.followed} of ${plural(stats.logged, 'day')}${off.length ? ` (${off.join(', ')})` : ''}`
  const next = stats.nextRecovery
  if (stats.outcomeDays >= MIN_OUTCOME_DAYS && next.followed != null) {
    s += `; mornings after followed days averaged ${next.followed} recovery`
    const other = next.harder != null ? ['harder', next.harder] : next.easier != null ? ['easier', next.easier] : null
    if (other) s += `, after ${other[0]} days ${other[1]}`
  }
  return `${s}.`
}
