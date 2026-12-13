import { CalendarDays } from 'lucide-react'
import { useEffect } from 'react'
import { toDec, toLabel } from './dayTime'
import MiniTimeline from './MiniTimeline'
import ModifierRow from './ModifierRow'
import { scoreColor } from './readiness'
import TimeInput from './TimeInput'
import ScheduleBlocks from './ScheduleBlocks'
import { applyBlockEdits, isCalendarBlock } from './calendarBlocks'

// Google Calendar's part in today's schedule: how many blocks came from it, when it last
// synced, and Refresh (or what went wrong, with Retry).
function CalendarSyncLine({ sync, count }) {
  const muted = { color: 'var(--color-text-muted)' }
  const when = sync.syncedAt ? sync.syncedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase() : null
  const from = sync.names.length === 1 ? sync.names[0] : 'your calendars'
  return (
    <div className="flex items-start gap-2 text-[11px] rounded-xl px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.05)', border: '0.5px solid rgb(var(--rgb-blue) / 0.18)' }}>
      <CalendarDays size={14} className="shrink-0 mt-px" style={{ color: 'var(--color-blue-text)' }} />
      <div className="flex-1 min-w-0">
        <p style={muted}>
          {sync.state === 'syncing' ? `Reading ${from}…`
            : sync.state === 'error' ? null
            : `${count} block${count === 1 ? '' : 's'} from ${from}${when ? ` · synced ${when}` : ''}. Edit or remove any of them.`}
        </p>
        {sync.state !== 'syncing' && sync.failed.map(f => (
          <p key={f.name} style={{ color: 'var(--color-bad-text)' }}>Couldn't read {f.name}: {f.error}</p>
        ))}
      </div>
      <button onClick={sync.refresh} disabled={sync.state === 'syncing'} className="font-semibold shrink-0 disabled:opacity-50" style={{ color: 'var(--color-blue-text)' }}>
        {sync.failed.length && sync.state !== 'syncing' ? 'Retry' : 'Refresh'}
      </button>
    </div>
  )
}

// The day's inputs (bedtime, schedule blocks, modifiers, Log): a drawer on desktop, a full
// screen on a phone. Every change goes through save(patch); readOnly shows a past day as saved.
// calendarSync: the calendars' sync state for today (useCalendars: { names, state, failed, syncedAt, refresh }),
// null when it isn't connected or the day is read-only.
export default function PlanMyDay({ day, scores, whoop, wake, effectiveBed, readOnly, planEvents, calendarSync, save, onClose }) {
  const { blocks, bed, stress, injury } = day
  const hasCheckedIn = Boolean(day.loggedAt)
  const { windows, freeHours: totalFreeHours, modPenalty, externalScore } = scores
  const bestWindow = windows[0] ?? { duration: 0 }
  const extScoreColor = scoreColor(externalScore)
  const dateLabel = new Date(day.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-end"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.4)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="plan-my-day-title"
        className="h-full w-full sm:max-w-[520px] flex flex-col"
        style={{ backgroundColor: 'var(--color-white)', boxShadow: '-12px 0 48px rgb(var(--rgb-black) / 0.18)' }}>

        {/* Header: title, close, and the day's timeline + external load as it changes */}
        <div className="px-6 pt-5 pb-4 shrink-0" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 id="plan-my-day-title" className="font-semibold text-base">{readOnly ? 'Day as saved' : 'Plan my day'}</h2>
              <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{dateLabel}</p>
            </div>
            <button onClick={onClose} aria-label="Close"
              className="w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>
              ✕
            </button>
          </div>
          <div className="flex items-center gap-3">
            <MiniTimeline wake={wake} bed={effectiveBed} blocks={blocks} windows={windows} dark={false} />
            <div className="flex items-baseline shrink-0" title="External load score">
              <span className="data-value text-xl font-bold leading-none" style={{ color: extScoreColor.text }}>{externalScore}</span>
              <span className="text-[10px] ml-1" style={{ color: 'var(--color-text-muted)' }}>/ 100</span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-5">
          {/* ── Step 1: Bedtime ── */}
          <div className="mb-5">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>1</span>
              <p className="section-title">Expected bedtime</p>
            </div>
            <div className="pl-7 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] w-14 shrink-0" style={{ color: 'var(--color-text-muted)' }}>Bedtime</span>
                {whoop.wakeTime ? (
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0" title="From Whoop"
                    style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.04)', border: 'var(--border)' }}>
                    <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>⌚ Wake</span>
                    <span className="data-value text-xs font-semibold" style={{ color: 'var(--color-text)' }}>{toLabel(toDec(wake))}</span>
                  </div>
                ) : (
                  <>
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Wake</span>
                    <TimeInput value={day.wake} onChange={v => save({ wake: v })} disabled={readOnly} />
                  </>
                )}
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>→</span>
                <TimeInput value={bed} onChange={v => save({ bed: v })} disabled={readOnly} />
                {bed
                  ? <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      {Math.round((toDec(bed) - toDec(wake)) * 10) / 10}h day
                    </span>
                  : <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      {readOnly ? 'No bedtime saved' : 'Select your target bedtime'}
                    </span>
                }
              </div>
            </div>
          </div>

          {/* ── Step 2: Schedule ── */}
          <div className="mb-5 pt-5" style={{ borderTop: 'var(--border)' }}>
            <div className="flex items-center gap-2.5 mb-4">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>2</span>
              <p className="section-title">Set your schedule</p>
            </div>

            <div className="pl-7 space-y-2">

              {calendarSync && <CalendarSyncLine sync={calendarSync} count={blocks.filter(isCalendarBlock).length} />}

              <ScheduleBlocks blocks={blocks} bed={bed} planEvents={planEvents} readOnly={readOnly}
                onChange={next => save(applyBlockEdits(blocks, next, day.calendar ?? null))} />

              {/* Best ride window */}
              {windows.length > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl px-3 py-2"
                  style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.06)', border: '0.5px solid rgb(var(--rgb-good) / 0.18)' }}>
                  <span className="text-[10px] font-medium" style={{ color: 'var(--color-good-text)' }}>Best window</span>
                  <span className="data-value text-xs font-bold" style={{ color: 'var(--color-good-text)' }}>{bestWindow.duration}h</span>
                  <span className="data-value text-[10px]" style={{ color: 'rgb(var(--rgb-good) / 0.70)' }}>
                    {toLabel(bestWindow.start)} – {toLabel(bestWindow.end)}
                  </span>
                </div>
              )}

            </div>

          </div>

          {/* ── Step 3: Modifiers ── */}
          <div className="mb-5 pt-5" style={{ borderTop: 'var(--border)' }}>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>3</span>
              <p className="section-title">Enter Modifiers</p>
            </div>
            <div className="pl-7 space-y-1.5">
              <ModifierRow
                label="Stress"
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'mild', label: 'Mild' },
                  { value: 'moderate', label: 'Moderate' },
                  { value: 'severe', label: 'Severe' },
                ]}
                value={stress}
                onChange={v => save({ stress: v })}
                disabled={readOnly}
              />
              <ModifierRow
                label="Injury"
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'minor', label: 'Minor' },
                  { value: 'major', label: 'Major' },
                ]}
                value={injury}
                onChange={v => save({ injury: v })}
                disabled={readOnly}
              />
            </div>
          </div>

          {/* ── Score breakdown + Log ── */}
          <div className="pt-4" style={{ borderTop: 'var(--border)' }}>
            <div className="flex items-center gap-2 mb-4 text-[11px] flex-wrap">
              <div className="flex items-baseline gap-0.5 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.08)' }}>
                <span style={{ color: 'var(--color-good-text)' }}>Free time</span>
                <span className="data-value font-bold ml-1" style={{ color: 'var(--color-good-text)' }}>{totalFreeHours.toFixed(1)}h</span>
              </div>
              {modPenalty > 0 && <>
                <span style={{ color: 'var(--color-text-muted)' }}>−</span>
                <div className="flex items-baseline gap-0.5 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.06)' }}>
                  <span style={{ color: 'var(--color-bad-text)' }}>Modifiers</span>
                  <span className="data-value font-bold ml-1" style={{ color: 'var(--color-bad-text)' }}>{modPenalty}</span>
                </div>
              </>}
              <span style={{ color: 'var(--color-text-muted)' }}>=</span>
              <div className="flex items-baseline gap-0.5 px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: extScoreColor.bg }}>
                <span className="data-value font-bold" style={{ color: extScoreColor.text }}>{externalScore}</span>
                <span style={{ color: 'var(--color-text-muted)' }}>/100</span>
              </div>
            </div>

            {readOnly ? (
              <p className="text-[11px]" style={{ color: hasCheckedIn ? 'var(--color-good-text)' : 'var(--color-text-muted)' }}>
                {hasCheckedIn
                  ? `Day logged at ${new Date(day.loggedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
                  : 'This day was not logged.'}
              </p>
            ) : hasCheckedIn ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--color-good-text)' }}>
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-good)' }} />
                  Day logged · readiness active
                </div>
                <button
                  onClick={() => save({ loggedAt: null })}
                  className="text-[11px] px-2.5 py-1 rounded transition-colors"
                  style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}
                >
                  Update
                </button>
              </div>
            ) : (
              <button
                onClick={() => { save({ loggedAt: new Date().toISOString() }); onClose() }}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-colors hover:opacity-90"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
              >
                Log today's readiness
              </button>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  )
}
