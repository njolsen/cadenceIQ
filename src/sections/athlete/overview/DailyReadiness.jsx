import { toDec, toLabel, gapsFromBlocks } from './dayTime'
import MiniTimeline from './MiniTimeline'
import ModifierRow from './ModifierRow'
import { scoreColor, readinessLabel, STRESS_PENALTY, INJURY_PENALTY, trainingRec, internalHealth } from './readiness'
import TimeInput from './TimeInput'
import ScheduleBlocks from './ScheduleBlocks'

// One day's readiness: the saved day (see services/scheduleApi.js) plus Whoop. Every change
// goes through onSave(patch); readOnly (a past day) shows the day as saved, with no editing.
export default function DailyReadiness({ day, readOnly, onSave, planEvents = [], whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop, onDisconnectWhoop }) {
  const whoop = internalHealth(whoopLive)
  const hasRecovery = whoop.recovery != null
  // 'past' | 'disconnected' | 'loading' | 'error' | 'ready'
  // A past day shows the Whoop recovery saved for it (recovery_days), or 'past' when none was saved.
  const whoopState = readOnly ? (whoopLive ? 'ready' : 'past') : !whoopStatus?.connected ? 'disconnected' : whoopLive ? 'ready' : whoopLoadFailed ? 'error' : 'loading'

  const { blocks, bed, stress, injury } = day
  const hasCheckedIn = Boolean(day.loggedAt)
  // Wake comes from Whoop when available (read-only); otherwise the athlete sets it. Whoop's
  // wake is saved with the day so a past day's timeline can be redrawn without Whoop.
  // A past day keeps the wake saved with it (local clock time); saved Whoop wake fills a gap.
  const wake = (readOnly ? day.wake : null) ?? whoop.wakeTime ?? day.wake ?? '06:00' // 06:00 only for timeline math until set
  const effectiveBed = bed ?? '22:00' // fallback for timeline calculations until user sets bedtime
  const save = patch => onSave({ wake: whoop.wakeTime ?? day.wake, ...patch })

  // Computed values
  const windows    = gapsFromBlocks(wake, effectiveBed, blocks)
  const bestWindow = windows[0] ?? { duration: 0 }
  const availHours = bestWindow.duration

  // External load score: how much quality training time does the day allow?
  // Base = free hours scored against a 7h reference (a full Cat 1 training day).
  // Commitments already reduce free hours — no separate penalty needed.
  // Modifiers (illness/alcohol/injury) subtract because body state caps what time allows.
  const totalFreeHours = windows.reduce((s, w) => s + w.duration, 0)
  const FREE_HOURS_REF = 7
  const baseScore  = Math.min(100, Math.round((totalFreeHours / FREE_HOURS_REF) * 100))
  const modPenalty = STRESS_PENALTY[stress] + INJURY_PENALTY[injury]
  const externalScore = Math.max(0, Math.min(100, baseScore - modPenalty))
  const extScoreColor = scoreColor(externalScore)

  // Training readiness: average of Whoop internal score + external score
  // Only revealed once the user explicitly logs their day
  // Without a Whoop recovery score, readiness is the external score alone and is labeled that way.
  const readiness = !hasCheckedIn ? null : hasRecovery ? Math.round((whoop.recovery + externalScore) / 2) : externalScore
  const readinessPartial = readiness !== null && !hasRecovery
  const c = readiness !== null
    ? scoreColor(readiness)
    : { fill: 'rgb(var(--rgb-white) / 0.18)', text: 'rgb(var(--rgb-white) / 0.18)', bg: 'rgb(var(--rgb-white) / 0.05)' }
  const rec = trainingRec(availHours, hasRecovery ? (readiness ?? whoop.recovery) : null)


  return (
    <>
    <div className="card overflow-hidden">

      {/* ── Dark hero header ── */}
      <div style={{ backgroundColor: 'var(--color-navy)' }}>
        <div className="px-5 pt-4 pb-4">
          <div className="flex flex-col sm:flex-row items-stretch">

            {/* ── Left — Training Readiness ring ── */}
            <div className="flex flex-col items-center justify-center sm:pr-6 py-1">
              <p className="text-[9px] uppercase tracking-widest font-semibold mb-3"
                style={{ color: 'var(--color-white)' }}>{readOnly ? 'Training Readiness' : "Today's Training Readiness"}</p>
              <div className="relative" style={{ width: 148, height: 148 }}>
                <svg width="148" height="148" style={{ transform: 'rotate(-90deg)' }}>
                  {/* Track */}
                  <circle cx="74" cy="74" r="60" fill="none" stroke="rgb(var(--rgb-white) / 0.07)" strokeWidth="11" />
                  {/* Whoop base arc */}
                  {hasRecovery && <circle cx="74" cy="74" r="60" fill="none"
                    stroke="rgb(var(--rgb-good) / 0.25)" strokeWidth="11" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 60 * whoop.recovery / 100} ${2 * Math.PI * 60}`}
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />}
                  {/* Combined readiness arc */}
                  <circle cx="74" cy="74" r="60" fill="none"
                    stroke={c.fill} strokeWidth="11" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 60 * (readiness ?? 0) / 100} ${2 * Math.PI * 60}`}
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="data-value font-bold" style={{ fontSize: 46, lineHeight: 1, color: c.fill }}>
                    {readiness !== null ? readiness : '—'}
                  </span>
                  {readiness !== null ? (
                    <p className="text-[10px] font-semibold mt-1 text-center px-2 leading-tight" style={{ color: c.fill }}>
                      {readinessPartial ? 'External load only' : readinessLabel(readiness)}
                    </p>
                  ) : (
                    <p className="text-[9px] text-center px-4 mt-1 leading-snug" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>
                      Log load<br />to unlock
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-3">
                <span className="text-[10px]" style={{ color: 'rgb(var(--rgb-white) / 0.80)' }}>Internal Health</span>
                <span className="text-[10px]" style={{ color: 'rgb(var(--rgb-white) / 0.50)' }}>+</span>
                <span className="text-[10px]" style={{ color: 'rgb(var(--rgb-white) / 0.80)' }}>External Load</span>
              </div>
            </div>

            {/* Divider: vertical beside the ring, horizontal under it on a phone */}
            <div className="hidden sm:block" style={{ width: '1px', backgroundColor: 'rgb(var(--rgb-white) / 0.12)', flexShrink: 0, alignSelf: 'stretch' }} />
            <div className="sm:hidden" style={{ height: '1px', backgroundColor: 'rgb(var(--rgb-white) / 0.12)', marginTop: 16, marginBottom: 16 }} />

            {/* ── Right column: Internal Health + External Load side by side, My Day below ── */}
            <div className="flex-1 min-w-0 flex flex-col sm:pl-6">

              {/* Top row: Internal Health | divider | External Load */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-0 flex-1">

                {/* Internal Health */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="data-value text-[9px] uppercase tracking-widest font-semibold"
                      style={{ color: 'var(--color-white)' }}>Internal Health</p>
                    {readOnly ? null : whoopStatus?.connected ? (
                      <button onClick={onDisconnectWhoop}
                        className="text-[9px] font-medium px-1.5 py-0.5 rounded"
                        style={{ color: 'rgb(var(--rgb-white) / 0.70)', backgroundColor: 'rgb(var(--rgb-white) / 0.10)' }}>
                        Whoop ✓
                      </button>
                    ) : (
                      <button onClick={onConnectWhoop}
                        className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                        style={{ color: 'var(--color-good)', backgroundColor: 'rgb(var(--rgb-good) / 0.12)' }}>
                        Connect Whoop
                      </button>
                    )}
                  </div>
                  {whoopState === 'past' && (
                    <p className="text-[11px] leading-snug" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>
                      No Whoop recovery was saved for this day, so its readiness is external load only.
                    </p>
                  )}
                  {whoopState === 'disconnected' && (
                    <p className="text-[11px] leading-snug" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>
                      Connect Whoop to see recovery, HRV, sleep and resting HR.
                    </p>
                  )}
                  {whoopState === 'loading' && (
                    <p className="text-[11px]" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>Loading today's Whoop data…</p>
                  )}
                  {whoopState === 'error' && (
                    <p className="text-[11px]" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>
                      Couldn't load Whoop data.{' '}
                      <button onClick={onRetryWhoop} className="font-semibold underline" style={{ color: 'var(--color-white)' }}>Retry</button>
                    </p>
                  )}
                  {whoopState === 'ready' && (
                    <>
                      <div className="flex items-baseline gap-2">
                        <span className="data-value text-[9px] uppercase tracking-wider"
                          style={{ color: 'var(--color-white)' }}>Recovery Score</span>
                        {hasRecovery ? (
                          <span className="data-value text-base font-bold leading-none"
                            style={{ color: scoreColor(whoop.recovery).fill }}>
                            {whoop.recovery}
                          </span>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>Not scored yet</span>
                        )}
                        {hasRecovery && whoop.recoveryDate && whoop.recoveryDate !== day.date && (
                          <span className="text-[9px]" style={{ color: 'rgb(var(--rgb-white) / 0.60)' }}>
                            from {new Date(whoop.recoveryDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                        {[
                          { label: 'HRV',   val: whoop.hrv,   unit: 'ms',  trend: whoop.hrvTrend,   lowerIsBetter: false },
                          { label: 'Sleep', val: whoop.sleep, unit: 'h',   trend: whoop.sleepTrend, lowerIsBetter: false },
                          { label: 'RHR',   val: whoop.rhr,   unit: 'bpm', trend: whoop.rhrTrend,   lowerIsBetter: true  },
                        ].map(m => {
                          // trend is the raw direction of the number; color says whether that's good
                          const good = m.lowerIsBetter ? m.trend === 'down' : m.trend === 'up'
                          const col = m.val == null || !m.trend || m.trend === 'flat' ? 'var(--color-white)' : good ? 'var(--color-good)' : 'var(--color-bad)'
                          const arrow = m.trend === 'up' ? '↑' : m.trend === 'down' ? '↓' : m.trend === 'flat' ? '→' : ''
                          return (
                            <div key={m.label}>
                              <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                                style={{ color: 'var(--color-white)' }}>{m.label}</p>
                              <p className="data-value font-bold" style={{ fontSize: 18, lineHeight: 1, color: col }}>
                                {m.val ?? '—'}{m.val != null && <span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgb(var(--rgb-white) / 0.70)' }}>{m.unit}</span>}
                              </p>
                              {m.val != null && <p className="data-value text-[10px] mt-0.5" style={{ color: col }}>{arrow}</p>}
                            </div>
                          )
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* Inner vertical divider */}
                <div className="hidden sm:block" style={{ width: '1px', alignSelf: 'stretch', backgroundColor: 'rgb(var(--rgb-white) / 0.10)', flexShrink: 0, marginLeft: 20, marginRight: 20 }} />
                <div className="sm:hidden" style={{ height: '1px', backgroundColor: 'rgb(var(--rgb-white) / 0.10)', marginTop: 16, marginBottom: 16 }} />

                {/* External Load */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="data-value text-[9px] uppercase tracking-widest font-semibold"
                      style={{ color: 'var(--color-white)' }}>External Load</p>
                    <span className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: hasCheckedIn ? 'var(--color-good)' : 'rgb(var(--rgb-white) / 0.18)' }} />
                    <span className="data-value text-[9px]"
                      style={{ color: hasCheckedIn ? 'var(--color-good)' : 'rgb(var(--rgb-white) / 0.25)' }}>
                      {hasCheckedIn ? 'Day logged' : 'Log below ↓'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: 'var(--color-white)' }}>Commitments</p>
                      <p className="data-value font-bold" style={{ fontSize: 18, lineHeight: 1, color: blocks.length > 3 ? 'var(--color-medium)' : 'rgb(var(--rgb-white) / 0.75)' }}>
                        {blocks.length}<span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgb(var(--rgb-white) / 0.70)' }}>{blocks.length === 1 ? 'blk' : 'blks'}</span>
                      </p>
                    </div>
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: 'var(--color-white)' }}>Free Time</p>
                      <p className="data-value font-bold"
                        style={{ fontSize: 18, lineHeight: 1, color: totalFreeHours >= 4 ? 'var(--color-good)' : totalFreeHours >= 2 ? 'var(--color-medium)' : 'var(--color-bad)' }}>
                        {totalFreeHours.toFixed(1)}<span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgb(var(--rgb-white) / 0.70)' }}>h</span>
                      </p>
                    </div>
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: 'var(--color-white)' }}>Modifiers</p>
                      {modPenalty > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          {stress !== 'none' && <span className="data-value text-[10px] font-semibold capitalize" style={{ color: 'var(--color-medium)' }}>{stress} stress</span>}
                          {injury !== 'none' && <span className="data-value text-[10px] font-semibold capitalize" style={{ color: 'var(--color-medium)' }}>{injury} injury</span>}
                        </div>
                      ) : (
                        <p className="data-value text-[10px]" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>None</p>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Horizontal divider */}
              <div style={{ height: '1px', backgroundColor: 'rgb(var(--rgb-white) / 0.10)', flexShrink: 0, marginTop: 16, marginBottom: 16 }} />

              {/* My Day — timeline anchored at bottom */}
              <div className="flex items-center gap-4">
                <p className="data-value text-[9px] uppercase tracking-widest font-semibold shrink-0"
                  style={{ color: 'var(--color-white)' }}>My Day</p>
                <MiniTimeline wake={wake} bed={effectiveBed} blocks={blocks} windows={windows} dark={true} />
                <div className="flex items-baseline gap-0.5 shrink-0">
                  <span className="data-value text-2xl font-bold leading-none" style={{ color: extScoreColor.fill }}>
                    {externalScore}
                  </span>
                  <span className="text-[10px] ml-1" style={{ color: 'rgb(var(--rgb-white) / 0.70)' }}>/ 100</span>
                </div>
              </div>

            </div>

          </div>
        </div>
      </div>

      {/* ── My Day body ── */}
      <div style={{ borderBottom: 'var(--border)' }}>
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

              <ScheduleBlocks blocks={blocks} bed={bed} planEvents={planEvents} readOnly={readOnly} onChange={next => save({ blocks: next })} />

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
                  className="text-[11px] px-2.5 py-1 rounded-full transition-colors"
                  style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}
                >
                  Update
                </button>
              </div>
            ) : (
              <button
                onClick={() => save({ loggedAt: new Date().toISOString() })}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-colors hover:opacity-90"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
              >
                Log today's readiness →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Recommendation footer (today only) ── */}
      {!readOnly && <div className="px-5 py-3.5 flex items-start gap-3">
        <span className="w-2 h-2 rounded-full mt-1 shrink-0" style={{ backgroundColor: rec.color }} />
        <div>
          <span className="text-sm font-semibold mr-2">{rec.label}</span>
          <span className="text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{rec.desc}</span>
        </div>
      </div>}
    </div>
    </>
  )
}
