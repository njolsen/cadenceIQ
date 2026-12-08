import { useState } from 'react'
import { toDec, toLabel, gapsFromBlocks } from './dayTime'
import MiniTimeline from './MiniTimeline'
import ModifierRow from './ModifierRow'
import { scoreColor, readinessLabel, STRESS_PENALTY, INJURY_PENALTY, trainingRec, BLOCK_DEFAULTS, internalHealth } from './readiness'
import TimeInput from './TimeInput'
import { todayIso } from '../../../lib/dates'
import { tint } from '../../../lib/colors'

export default function DailyReadiness({ blocks, setBlocks, planEvents = [], whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop, onDisconnectWhoop }) {
  const whoop = internalHealth(whoopLive)
  const hasRecovery = whoop.recovery != null
  // 'disconnected' | 'loading' | 'error' | 'ready'
  const whoopState = !whoopStatus?.connected ? 'disconnected' : whoopLive ? 'ready' : whoopLoadFailed ? 'error' : 'loading'

  const [planDate] = useState(todayIso())
  const planDateObj = new Date(planDate + 'T12:00:00')
  const dayName = planDateObj.toLocaleDateString('en-US', { weekday: 'long' })
  const dateStr = planDateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

  // Wake comes from Whoop when available (read-only); otherwise the athlete sets it.
  const [wakeInput, setWakeInput] = useState(null)
  const wake = whoop.wakeTime ?? wakeInput ?? '06:00' // 06:00 only for timeline math until set

  const [bed, setBed] = useState(null)
  const effectiveBed = bed ?? '22:00' // fallback for timeline calculations until user sets bedtime
  const [addForm,      setAddForm]      = useState({ ...BLOCK_DEFAULTS })
  const [showAddForm,  setShowAddForm]  = useState(false)
  const [editingId,    setEditingId]    = useState(null)
  const [editForm,     setEditForm]     = useState({})
  const [stress,       setStress]       = useState('none')
  const [injury,       setInjury]       = useState('none')
  const [hasCheckedIn, setHasCheckedIn] = useState(false)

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

  const BLOCK_COLOR = { work: 'var(--color-blue)', school: 'var(--color-blue)', social: 'var(--color-faint)', family: 'var(--color-faint)', other: 'var(--color-faint)' } // categories: blue and grey (CIQ-52)
  const BLOCK_LABEL = { work: 'Work', school: 'School', social: 'Social', family: 'Family', other: 'Other' }
  const TAG_OPTIONS = ['work', 'school', 'social', 'family', 'other']

  return (
    <>
    <p className="text-base font-bold mb-3" style={{ color: 'var(--color-navy)' }}>
      {dayName}, {dateStr}
    </p>
    <div className="card overflow-hidden">

      {/* ── Dark hero header ── */}
      <div style={{ backgroundColor: 'var(--color-navy)' }}>
        <div className="px-5 pt-4 pb-4">
          <div className="flex items-stretch">

            {/* ── Left — Training Readiness ring ── */}
            <div className="flex flex-col items-center justify-center pr-6 py-1">
              <p className="text-[9px] uppercase tracking-widest font-semibold mb-3"
                style={{ color: 'var(--color-white)' }}>Today's Training Readiness</p>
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

            {/* Vertical divider */}
            <div style={{ width: '1px', backgroundColor: 'rgb(var(--rgb-white) / 0.12)', flexShrink: 0, alignSelf: 'stretch' }} />

            {/* ── Right column: Internal Health + External Load side by side, My Day below ── */}
            <div className="flex-1 flex flex-col pl-6">

              {/* Top row: Internal Health | divider | External Load */}
              <div className="flex items-start gap-0 flex-1">

                {/* Internal Health */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="data-value text-[9px] uppercase tracking-widest font-semibold"
                      style={{ color: 'var(--color-white)' }}>Internal Health</p>
                    {whoopStatus?.connected ? (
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
                        {hasRecovery && whoop.recoveryDate && whoop.recoveryDate !== planDate && (
                          <span className="text-[9px]" style={{ color: 'rgb(var(--rgb-white) / 0.60)' }}>
                            from {new Date(whoop.recoveryDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
                          </span>
                        )}
                      </div>
                      <div className="flex items-start gap-5">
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
                <div style={{ width: '1px', alignSelf: 'stretch', backgroundColor: 'rgb(var(--rgb-white) / 0.10)', flexShrink: 0, marginLeft: 20, marginRight: 20 }} />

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
                  <div className="flex items-start gap-5">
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
              <div className="flex items-center gap-2.5">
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
                    <TimeInput value={wakeInput} onChange={setWakeInput} />
                  </>
                )}
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>→</span>
                <TimeInput value={bed} onChange={setBed} />
                {bed
                  ? <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      {Math.round((toDec(bed) - toDec(wake)) * 10) / 10}h day
                    </span>
                  : <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      Select your target bedtime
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

              {/* Prompt + preset chips */}
              {(() => {
                const decToHHMM = dec => {
                  const h = Math.floor(dec), m = Math.round((dec - h) * 60)
                  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
                }
                const workBlock  = blocks.find(b => b.type === 'work')
                const workStart  = workBlock?.start ?? '09:00'
                const preWorkDec = Math.max(0, toDec(workStart) - 2)
                const windDownDec = bed ? Math.max(0, toDec(bed) - 2) : null

                const PRESETS = [
                  {
                    key: 'work',
                    label: 'Work',
                    sub: '9am – 5pm',
                    block: { type: 'work', label: 'Work', start: '09:00', end: '17:00' },
                  },
                  windDownDec != null && {
                    key: 'winddown',
                    label: 'Wind Down',
                    sub: `${toLabel(windDownDec)} – ${toLabel(toDec(bed))}`,
                    block: { type: 'other', label: 'Wind Down', start: decToHHMM(windDownDec), end: bed },
                  },
                  {
                    key: 'prework',
                    label: 'Pre-Work',
                    sub: `${toLabel(preWorkDec)} – ${toLabel(toDec(workStart))}`,
                    block: { type: 'other', label: 'Pre-Work', start: decToHHMM(preWorkDec), end: workStart },
                  },
                ].filter(Boolean)

                const visible = PRESETS.filter(p => !blocks.some(b => b.label === p.block.label))
                return (
                  <div className="space-y-2">
                    <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                      Add scheduled items of your day
                    </p>
                    {visible.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {visible.map(p => (
                          <button
                            key={p.key}
                            onClick={() => { setAddForm({ ...p.block }); setShowAddForm(true) }}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-medium transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: BLOCK_COLOR[p.block.type] ? `${tint(BLOCK_COLOR[p.block.type], 9)}` : 'rgb(var(--rgb-ink) / 0.06)',
                              border: `0.5px solid ${tint(BLOCK_COLOR[p.block.type] ?? 'rgb(var(--rgb-ink) / 0.15)', 25)}`,
                              color: 'var(--color-text)',
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: BLOCK_COLOR[p.block.type] ?? 'var(--color-faint)' }} />
                            <span>{p.label}</span>
                            <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>{p.sub}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Plan events from calendar — rendered as all-day items alongside committed blocks */}
              {planEvents.map(e => (
                <div key={e.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl"
                  style={{ border: '0.5px solid rgb(var(--rgb-faint) / 0.28)', backgroundColor: 'rgb(var(--rgb-faint) / 0.06)' }}>
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: 'var(--color-faint)' }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-semibold">{e.name}</p>
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'rgb(var(--rgb-faint) / 0.15)', color: 'var(--color-text-muted)', letterSpacing: '0.02em' }}>
                        From calendar
                      </span>
                    </div>
                    <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>All day</p>
                  </div>
                </div>
              ))}

              {/* Committed items */}
              {blocks.map(b => {
                const dur = Math.max(0, toDec(b.end) - toDec(b.start))
                const isEditing = editingId === b.id

                if (isEditing) {
                  return (
                    <div key={b.id} className="rounded-xl px-3 py-2.5 space-y-2"
                      style={{ border: '0.5px solid rgb(var(--rgb-blue) / 0.40)', backgroundColor: 'rgb(var(--rgb-blue) / 0.04)' }}>
                      <div className="flex flex-wrap gap-1.5">
                        {TAG_OPTIONS.map(t => {
                          const active = editForm.type === t
                          return (
                            <button key={t}
                              onClick={() => setEditForm(f => ({ ...f, type: t }))}
                              className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                              style={active
                                ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', fontWeight: 600 }
                                : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }
                              }
                            >{BLOCK_LABEL[t]}</button>
                          )
                        })}
                      </div>
                      <input
                        value={editForm.label || ''}
                        onChange={e => setEditForm(f => ({ ...f, label: e.target.value }))}
                        placeholder={`Name (e.g. "${BLOCK_LABEL[editForm.type]}")`}
                        className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
                        style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
                        <TimeInput value={editForm.start} onChange={v => setEditForm(f => ({ ...f, start: v }))} />
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
                        <TimeInput value={editForm.end} onChange={v => setEditForm(f => ({ ...f, end: v }))} />
                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                            style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}
                          >Cancel</button>
                          <button
                            onClick={() => {
                              setBlocks(prev => prev.map(x => x.id !== b.id ? x : {
                                ...x, ...editForm,
                                label: editForm.label?.trim() || BLOCK_LABEL[editForm.type],
                              }))
                              setEditingId(null)
                            }}
                            className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
                            style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
                          >Save</button>
                        </div>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={b.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer group"
                    style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}
                    onClick={() => { setEditingId(b.id); setEditForm({ type: b.type, label: b.label, start: b.start, end: b.end }) }}>
                    <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: BLOCK_COLOR[b.type] ?? 'var(--color-faint)' }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold">{b.label}</p>
                      <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                        {toLabel(toDec(b.start))} – {toLabel(toDec(b.end))} · {dur.toFixed(1)}h
                      </p>
                    </div>
                    <span className="text-[10px] opacity-0 group-hover:opacity-100 transition-opacity mr-1"
                      style={{ color: 'var(--color-text-muted)' }}>Edit</span>
                    <button
                      onClick={e => { e.stopPropagation(); setBlocks(prev => prev.filter(x => x.id !== b.id)) }}
                      className="text-sm leading-none shrink-0 hover:opacity-50 transition-opacity"
                      style={{ color: 'var(--color-text-muted)' }}
                    >×</button>
                  </div>
                )
              })}

              {/* Add form — collapsed by default */}
              {!showAddForm ? (
                <button
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                  style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}
                  onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(true) }}
                >+ Add custom</button>
              ) : (
                <div className="rounded-xl px-3 py-2.5 space-y-2"
                  style={{ border: '0.5px dashed rgb(var(--rgb-ink) / 0.18)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
                  {/* Name first */}
                  <input
                    autoFocus
                    value={addForm.label}
                    onChange={e => setAddForm(f => ({ ...f, label: e.target.value }))}
                    placeholder={`Name (e.g. "${BLOCK_LABEL[addForm.type] ?? 'Work'}")`}
                    className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
                    style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }}
                  />
                  {/* Tags below */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium shrink-0" style={{ color: 'var(--color-text-muted)' }}>Tag:</span>
                    {TAG_OPTIONS.map(t => {
                      const active = addForm.type === t
                      return (
                        <button key={t}
                          onClick={() => setAddForm(f => ({ ...f, type: t }))}
                          className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                          style={active
                            ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', fontWeight: 600 }
                            : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }
                          }
                        >{BLOCK_LABEL[t]}</button>
                      )
                    })}
                  </div>
                  {/* Time + actions */}
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
                    <TimeInput value={addForm.start} onChange={v => setAddForm(f => ({ ...f, start: v }))} />
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
                    <TimeInput value={addForm.end} onChange={v => setAddForm(f => ({ ...f, end: v }))} />
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(false) }}
                        className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                        style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}
                      >Cancel</button>
                      <button
                        onClick={() => {
                          setBlocks(prev => [...prev, {
                            ...addForm,
                            type: addForm.type || 'other',
                            label: addForm.label.trim() || BLOCK_LABEL[addForm.type] || 'Block',
                            id: Date.now(),
                          }])
                          setAddForm({ ...BLOCK_DEFAULTS, type: '' })
                          setShowAddForm(false)
                        }}
                        className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
                        style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
                      >Add</button>
                    </div>
                  </div>
                </div>
              )}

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
                onChange={setStress}
              />
              <ModifierRow
                label="Injury"
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'minor', label: 'Minor' },
                  { value: 'major', label: 'Major' },
                ]}
                value={injury}
                onChange={setInjury}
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

            {hasCheckedIn ? (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--color-good-text)' }}>
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--color-good)' }} />
                  Day logged · readiness active
                </div>
                <button
                  onClick={() => setHasCheckedIn(false)}
                  className="text-[11px] px-2.5 py-1 rounded-full transition-colors"
                  style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}
                >
                  Update
                </button>
              </div>
            ) : (
              <button
                onClick={() => setHasCheckedIn(true)}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-colors hover:opacity-90"
                style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}
              >
                Log today's readiness →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Recommendation footer ── */}
      <div className="px-5 py-3.5 flex items-start gap-3">
        <span className="w-2 h-2 rounded-full mt-1 shrink-0" style={{ backgroundColor: rec.color }} />
        <div>
          <span className="text-sm font-semibold mr-2">{rec.label}</span>
          <span className="text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{rec.desc}</span>
        </div>
      </div>
    </div>
    </>
  )
}
