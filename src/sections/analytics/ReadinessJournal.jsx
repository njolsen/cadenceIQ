import { useEffect, useMemo, useState } from 'react'
import { loadDays } from '../../services/scheduleApi'
import { loadRecoveryDays } from '../../services/recoveryApi'
import { addDays } from '../../lib/pmc'
import { formatTss } from '../../lib/tss'
import { scoreColor } from '../athlete/overview/readiness'
import { ROLE_LABEL } from '../athlete/overview/todayOptions'
import WeeklyReview from './WeeklyReview'
import { buildJournal, journalStats, JOURNAL_DAYS, KIND_LABEL, ADHERENCE_STYLE as ADHERENCE } from './journal'

const MIN_OUTCOME_DAYS = 5 // fewer next-morning readings than this and the averages say little

const dayLabel = iso => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
const duration = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${String(Math.round((s % 3600) / 60)).padStart(2, '0')}m` : `${Math.round(s / 60)}m`)

function Score({ value, prefix = '' }) {
  if (value == null) return <span className="data-value" style={{ color: 'var(--color-faint)' }}>—</span>
  return <span className="data-value font-semibold" style={{ color: scoreColor(value).text }}>{prefix}{value}</span>
}

function Stat({ label, children, sub }) {
  return (
    <div className="card px-4 py-3">
      <p className="section-title mb-1">{label}</p>
      <div className="text-xl">{children}</div>
      {sub && <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>{sub}</p>}
    </div>
  )
}

// Each day's readiness and advice next to what was actually done (CIQ-19), last 90 days.
// timeOffPlan: the plan as adjusted for time off (CIQ-182), shown against the plan as written.
export default function ReadinessJournal({ userId, activities, today, timeOffPlan = null }) {
  const start = addDays(today, -(JOURNAL_DAYS - 1))
  const [data, setData] = useState({ status: 'loading', days: [], recoveries: {} })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    setData(d => ({ ...d, status: 'loading' }))
    // Whoop days are optional (not connected → readiness from external load only).
    Promise.all([loadDays(userId, start, today), loadRecoveryDays(userId, start, addDays(today, 1)).catch(() => ({}))])
      .then(([days, recoveries]) => { if (current) setData({ status: 'ready', days, recoveries }) })
      .catch(() => { if (current) setData(d => ({ ...d, status: 'error' })) })
    return () => { current = false }
  }, [userId, start, today, reload])

  const rows = useMemo(
    () => buildJournal({ days: data.days, recoveries: data.recoveries, rides: activities, start, end: today, timeOffPlan }),
    [data, activities, start, today, timeOffPlan])
  const stats = useMemo(() => journalStats(rows, today), [rows, today])

  if (data.status !== 'ready') {
    return (
      <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
        {data.status === 'error' ? (
          <>Couldn&apos;t load your journal.{' '}
            <button onClick={() => setReload(n => n + 1)} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
          </>
        ) : 'Loading your journal…'}
      </div>
    )
  }

  const enoughOutcomes = stats.outcomeDays >= MIN_OUTCOME_DAYS
  return (
    <div className="space-y-4">
      <WeeklyReview userId={userId} rows={rows} activities={activities} today={today} earliest={start} />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Days scored" sub={`last ${JOURNAL_DAYS} days, before today`}>
          <span className="data-value font-semibold">{stats.logged}</span>
        </Stat>
        <Stat label="Followed advice" sub={stats.logged ? `${stats.followed} of ${stats.logged} days` : 'no scored days yet'}>
          <span className="data-value font-semibold">{stats.followedPct == null ? '—' : `${stats.followedPct}%`}</span>
        </Stat>
        <Stat label="Went easier / harder" sub="than advised">
          <span className="data-value font-semibold" style={{ color: ADHERENCE.easier.color }}>{stats.easier}</span>
          <span className="text-sm mx-1.5" style={{ color: 'var(--color-faint)' }}>/</span>
          <span className="data-value font-semibold" style={{ color: ADHERENCE.harder.color }}>{stats.harder}</span>
        </Stat>
        <Stat label="Avg readiness" sub="on scored days">
          <Score value={stats.avgReadiness} />
        </Stat>
      </div>

      <div className="card px-4 py-3">
        <p className="section-title mb-2">Next-morning recovery</p>
        {enoughOutcomes ? (
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {['followed', 'easier', 'harder'].map(k => (
              <div key={k} className="flex items-baseline gap-2">
                <span style={{ color: ADHERENCE[k].color }}>After {ADHERENCE[k].label.toLowerCase()} days</span>
                <Score value={stats.nextRecovery[k]} />
                <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>({stats[k]} day{stats[k] === 1 ? '' : 's'})</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
            {rows.some(r => r.recovery != null || r.nextRecovery != null) ? (
              <>
                Shows your wearable&apos;s recovery the morning after days you followed the advice, went easier or went harder.
                Needs {MIN_OUTCOME_DAYS} scored days with a recovery the next morning ({stats.outcomeDays} so far).
              </>
            ) : (
              'Optional: with a wearable, this shows your recovery the morning after days you followed the advice, went easier or went harder. The journal works without one.'
            )}
          </p>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
          Nothing in the last {JOURNAL_DAYS} days yet. Log your readiness on the Overview each morning and it shows up here next to your rides.
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden sm:grid grid-cols-[7rem_4rem_4rem_1fr_1fr_5.5rem_4rem] gap-3 px-4 py-2 section-title"
            style={{ borderBottom: 'var(--border)' }}>
            <span>Day</span><span>Ready</span><span>Recov.</span><span>Advised / picked</span><span>Did</span><span>Result</span><span title="Whoop recovery the next morning">Next</span>
          </div>
          {rows.map(r => {
            const a = r.adherence && ADHERENCE[r.adherence]
            const recomputed = r.readiness?.source === 'recomputed'
            return (
              <div key={r.date} className="grid grid-cols-[1fr_auto] sm:grid-cols-[7rem_4rem_4rem_1fr_1fr_5.5rem_4rem] gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] items-center"
                style={{ borderBottom: 'var(--border)' }}>
                <span className="font-medium">{dayLabel(r.date)}{r.date === today && <span className="ml-1.5 text-[10px]" style={{ color: 'var(--color-pink-text)' }}>today</span>}</span>
                <span className="sm:order-none order-1 text-right sm:text-left"
                  title={recomputed ? 'Recomputed from the saved day: logged before the journal saved scores' : undefined}>
                  <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Ready</span>
                  <Score value={r.readiness?.score} prefix={recomputed ? '~' : ''} />
                </span>
                <span className="hidden sm:inline"><Score value={r.recovery} /></span>
                <span className="col-span-2 sm:col-span-1 order-2 sm:order-none truncate" style={{ color: r.readiness ? 'var(--color-text)' : 'var(--color-faint)' }}>
                  <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Advised</span>
                  {r.target ? r.target.label : 'Not scored'}
                  {r.target?.option && (
                    <span className="text-[10px] ml-1.5" style={{ color: 'var(--color-text-muted)' }}>picked · {(ROLE_LABEL[r.target.option] ?? r.target.option).toLowerCase()}</span>
                  )}
                  {r.timeOff && (r.timeOff.label || r.timeOff.changes.length > 0) && (
                    <span className="block text-[11px] truncate" style={{ color: 'var(--color-text-muted)' }} title={r.timeOff.changes.join(' · ')}>
                      {[r.timeOff.label, r.timeOff.changes.length ? `plan: ${r.timeOff.changes.join(' · ')}` : null].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                <span className="col-span-2 sm:col-span-1 order-3 sm:order-none truncate" title={r.actual.names.join(', ')}>
                  <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Did</span>
                  <span className="font-medium">{KIND_LABEL[r.actual.kind]}</span>
                  {r.actual.seconds > 0 && (
                    <span className="data-value text-[11px] ml-1.5" style={{ color: 'var(--color-text-muted)' }}>
                      {duration(r.actual.seconds)} · {formatTss(r.actual.tss, r.actual.tssEstimated)} TSS
                    </span>
                  )}
                </span>
                <span className="order-4 sm:order-none">
                  {a ? (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded" style={{ color: a.color, backgroundColor: a.bg }}>{a.label}</span>
                  ) : <span style={{ color: 'var(--color-faint)' }}>—</span>}
                </span>
                <span className="order-5 sm:order-none text-right sm:text-left">
                  <span className="sm:hidden text-[11px] mr-1" style={{ color: 'var(--color-text-muted)' }}>Next</span>
                  <Score value={r.nextRecovery} />
                </span>
              </div>
            )
          })}
        </div>
      )}
      <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
        Ride kinds: hard = a ride at 84%+ of FTP (power only), long = 2.5 h+ in a day, easy = under 65% of FTP (or under an hour without power), rest = under 20 min.
        A score with ~ was recomputed from the saved day.
      </p>
    </div>
  )
}
