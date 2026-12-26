import { useMemo, useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { loadDays } from '../../services/scheduleApi'
import { loadRecoveryDays } from '../../services/recoveryApi'
import { addDays } from '../../lib/pmc'
import EmptyState from '../../components/EmptyState'
import { CalendarDrawing } from '../../components/EmptyDrawings'
import WeeklyReview from './WeeklyReview.jsx'
import JournalGrid from './JournalGrid.jsx'
import JournalTable from './JournalTable'
import { buildJournal, journalStats, JOURNAL_DAYS } from './journal'
import { journalHeadline, MIN_OUTCOME_DAYS } from './journalGrid.js'

// Each day's readiness and advice next to what was actually done (CIQ-19), last 90 days. Since
// CIQ-192 at a glance: the weekly review, one sentence and a GitHub-style grid of the days; the
// day-by-day table is behind Show every day.
// timeOffPlan: the plan as adjusted for time off (CIQ-182), shown against the plan as written.
export default function ReadinessJournal({ userId, activities, today, timeOffPlan = null }) {
  const [showAll, setShowAll] = useState(false)
  const start = addDays(today, -(JOURNAL_DAYS - 1))
  // Whoop days are optional (not connected → readiness from external load only).
  const loaded = useLoad(`${userId}|${start}|${today}`, () =>
    Promise.all([loadDays(userId, start, today), loadRecoveryDays(userId, start, addDays(today, 1)).catch(() => ({}))])
      .then(([days, recoveries]) => ({ days, recoveries })), { keep: true })
  const data = { status: loaded.status, days: [], recoveries: {}, ...loaded.value }

  const rows = useMemo(
    () => buildJournal({ days: data.days, recoveries: data.recoveries, rides: activities, start, end: today, timeOffPlan }),
    [data.days, data.recoveries, activities, start, today, timeOffPlan])
  const stats = useMemo(() => journalStats(rows, today), [rows, today])

  if (data.status !== 'ready') {
    return (
      <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        {data.status === 'error' ? (
          <>Couldn&apos;t load your journal.{' '}
            <button onClick={loaded.reload} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
          </>
        ) : 'Loading your journal…'}
      </div>
    )
  }

  const enoughOutcomes = stats.outcomeDays >= MIN_OUTCOME_DAYS
  const hasWearable = rows.some(r => r.recovery != null || r.nextRecovery != null)
  return (
    <div className="space-y-4">
      <WeeklyReview userId={userId} rows={rows} activities={activities} today={today} earliest={start} />

      <div className="card px-5 py-4">
        <p className="section-title mb-1">Last {JOURNAL_DAYS} days</p>
        <p className="text-[15px] leading-snug mb-3">{journalHeadline(stats)}</p>
        {!enoughOutcomes && (
          <p className="text-[12px] -mt-2 mb-3" style={{ color: 'var(--color-text-muted)' }}>
            {hasWearable
              ? `How the mornings after went shows from ${MIN_OUTCOME_DAYS} scored days with a recovery the next morning (${stats.outcomeDays} so far).`
              : 'Optional: with a wearable, this also says how you recovered the morning after. The journal works without one.'}
          </p>
        )}
        <JournalGrid rows={rows} start={start} today={today} />
      </div>

      {rows.length === 0 ? (
        <EmptyState drawing={<CalendarDrawing />} title="Nothing in the journal yet" testId="journal-empty" minHeight={260}>
          The last {JOURNAL_DAYS} days are empty. The Overview scores each morning, and the day shows up here next to your rides.
        </EmptyState>
      ) : (
        <div>
          <button onClick={() => setShowAll(v => !v)} aria-expanded={showAll}
            className="text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
            {showAll ? 'Hide every day' : 'Show every day'}
          </button>
          {showAll && (
            <div className="mt-3 space-y-2">
              <JournalTable rows={rows} today={today} />
              <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                Ride kinds: hard = a ride at 84%+ of FTP (power only), long = 2.5 h+ in a day, easy = under 65% of FTP (or under an hour without power), rest = under 20 min.
                A score with ~ was recomputed from the saved day.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
