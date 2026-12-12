import { useState } from 'react'
import CoachThumbs from '../coach/CoachThumbs'
import MiniTimeline from './MiniTimeline'
import DayNav from './DayNav'
import { scoreColor, readinessLabel } from './readiness'
import { ADHERENCE_STYLE } from '../../analytics/journal'
import { toLabel } from './dayTime'

const timeOf = iso => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const soft = a => `rgb(var(--rgb-white) / ${a})`
const TONE = { good: 'var(--color-good)', medium: 'var(--color-medium)', bad: 'var(--color-bad)', neutral: 'var(--color-white)' }
const BADGE = { followed: 'var(--color-good)', easier: 'var(--color-medium)', harder: 'var(--color-bad)' }

function Ring({ readiness, partial, size }) {
  const c = readiness != null ? scoreColor(readiness).fill : soft(0.18)
  const stroke = size > 90 ? 9 : 7
  const mid = size / 2, r = mid - stroke, len = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={mid} cy={mid} r={r} fill="none" stroke={soft(0.08)} strokeWidth={stroke} />
        <circle cx={mid} cy={mid} r={r} fill="none" stroke={c} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${len * (readiness ?? 0) / 100} ${len}`} style={{ transition: 'stroke-dasharray 0.5s ease' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="data-value font-bold" style={{ fontSize: size > 90 ? 32 : 22, lineHeight: 1, color: c }}>{readiness ?? '—'}</span>
        <span className="text-[8px] uppercase tracking-widest mt-1" style={{ color: soft(0.7) }}>{partial ? 'external' : 'ready'}</span>
      </div>
    </div>
  )
}

// Marks words written by the AI coach (CIQ-71), not the app's rules.
function AiTag() {
  return <span className="text-[10px] uppercase tracking-widest font-semibold" style={{ color: 'var(--color-blue)' }} title="Worded by the AI coach from today's inputs">AI coach</span>
}

function Panel({ title, badge, children }) {
  return (
    <div className="rounded-2xl p-4 flex flex-col gap-2.5" style={{ backgroundColor: soft(0.06) }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: 'var(--color-faint)' }}>{title}</span>
        {badge}
      </div>
      {children}
    </div>
  )
}

function Stats({ items }) {
  if (!items.length) return null
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 data-value text-[12px]" style={{ color: soft(0.7) }}>
      {items.map(s => (
        <span key={s.label}>{s.label} <span style={{ color: TONE[s.tone ?? 'neutral'] }}>{s.value}</span></span>
      ))}
    </div>
  )
}

// The inputs behind the advice and what would change it (CIQ-21), opened from "Why?".
function WhyPanel({ factors, changes }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 rounded-2xl p-4" style={{ backgroundColor: soft(0.06) }}>
      <div>
        <p className="text-[11px] uppercase tracking-widest font-semibold mb-1.5" style={{ color: 'var(--color-faint)' }}>Why this advice</p>
        <ul className="space-y-1">
          {factors.map(f => (
            <li key={f.text} className="flex items-start gap-2 text-[13px]">
              <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: f.tone === 'neutral' ? 'var(--color-faint)' : TONE[f.tone] }} />
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      </div>
      {changes.length > 0 && (
        <div>
          <p className="text-[11px] uppercase tracking-widest font-semibold mb-1.5" style={{ color: 'var(--color-faint)' }}>What would change it</p>
          <ul className="space-y-1">
            {changes.map(c => (
              <li key={c} className="flex items-start gap-2 text-[13px]" style={{ color: soft(0.8) }}><span className="shrink-0">→</span><span>{c}</span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// What sits under the headline: the readiness label, or what's missing / loading.
function Subline({ scores, whoopState, readOnly, onConnectWhoop, onRetryWhoop }) {
  const parts = []
  if (scores.readiness != null) parts.push(scores.partial ? 'External load only' : readinessLabel(scores.readiness))
  else parts.push(readOnly ? 'Not logged' : 'Plan your day to unlock readiness')
  const link = { color: 'var(--color-blue)' }
  return (
    <span>
      {parts.join(' · ')}
      {whoopState === 'disconnected' && <> · <button onClick={onConnectWhoop} className="font-semibold" style={link}>Connect Whoop</button></>}
      {whoopState === 'loading' && ' · Loading Whoop…'}
      {whoopState === 'error' && <> · Couldn't load Whoop. <button onClick={onRetryWhoop} className="font-semibold underline" style={link}>Retry</button></>}
      {whoopState === 'past' && ' · No Whoop recovery saved'}
    </span>
  )
}

// The Overview's opening (CIQ-82): the day, the readiness ring and today's call, then
// yesterday and what it means for today, told in sentences (story.js). Below the navy part,
// the day's timeline and the button into Plan my day. Past days are read-only.
// yesterday: { status, story: yesterdayStory() | null, onRetry }; today: todayStory();
// why: { factors, changes } | null; nav: DayNav props.
export default function StoryHeader({ day, scores, whoopState, readOnly, wake, effectiveBed, yesterday, today, why, nav, onConnectWhoop, onRetryWhoop, onOpenPlan }) {
  const [whyOpen, setWhyOpen] = useState(false)
  const logged = Boolean(day.loggedAt)
  // The picked ride, placed at the start of the best free window.
  const best = scores.windows?.[0] ?? null
  const ride = best && day.choice?.minutes > 0 ? { start: best.start, end: Math.min(best.end, best.start + day.choice.minutes / 60) } : null
  const y = yesterday.story
  const badge = y?.adherence && (
    <span className="text-[11px] font-bold rounded-full px-2.5 py-0.5" style={{ backgroundColor: BADGE[y.adherence], color: 'var(--color-navy)' }}>
      {ADHERENCE_STYLE[y.adherence].label}{y.adherence === 'followed' ? ' ✓' : ''}
    </span>
  )

  return (
    <div className="card overflow-hidden">
      <div className="px-5 sm:px-7 pt-4 pb-6 flex flex-col gap-5" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <DayNav {...nav} dark />

        <div className="flex items-center gap-4 sm:gap-5">
          <div className="sm:hidden"><Ring readiness={scores.readiness} partial={scores.partial} size={72} /></div>
          <div className="hidden sm:block"><Ring readiness={scores.readiness} partial={scores.partial} size={104} /></div>
          <div className="min-w-0 flex flex-col gap-1.5">
            <h2 className="text-[20px] sm:text-[28px] font-bold leading-tight">{today.headline}</h2>
            <p className="text-[13px]" style={{ color: soft(0.75) }}>
              <Subline scores={scores} whoopState={whoopState} readOnly={readOnly} onConnectWhoop={onConnectWhoop} onRetryWhoop={onRetryWhoop} />
              {why && <> · <button onClick={() => setWhyOpen(o => !o)} aria-expanded={whyOpen} className="font-semibold" style={{ color: 'var(--color-blue)' }}>{whyOpen ? 'Hide why' : 'Why?'}</button></>}
            </p>
          </div>
        </div>

        {why && whyOpen && <WhyPanel factors={why.factors} changes={why.changes} />}

        <div className="grid gap-3 md:grid-cols-2">
          <Panel title={readOnly ? 'The day before' : 'Yesterday'} badge={badge}>
            {yesterday.status === 'error' ? (
              <p className="text-[14px]" style={{ color: soft(0.75) }}>
                Couldn't load yesterday. <button onClick={yesterday.onRetry} className="font-semibold underline" style={{ color: 'var(--color-blue)' }}>Retry</button>
              </p>
            ) : yesterday.status === 'loading' || !y ? (
              <p className="text-[14px]" style={{ color: soft(0.75) }}>Loading yesterday…</p>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed">{y.text}</p>
                <Stats items={y.stats} />
              </>
            )}
          </Panel>
          <Panel title={readOnly ? 'That day' : 'So today'} badge={today.ai ? <span className="flex items-center gap-2"><CoachThumbs kind="story" refKey={day.date} text={today.lines[0]} onDark /><AiTag /></span> : null}>
            {today.lines.length
              ? <div className="flex flex-col gap-1.5">{today.lines.map(l => <p key={l} className="text-[15px] leading-relaxed">{l}</p>)}</div>
              : <p className="text-[14px]" style={{ color: soft(0.75) }}>Nothing more to go on yet.</p>}
            <Stats items={today.chips} />
          </Panel>
        </div>
      </div>

      {/* The day line (CIQ-84): commitments, free time and the picked ride; the way into Plan my day */}
      <div className="px-5 sm:px-7 py-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
          <span>
            {readOnly ? 'That day' : 'Your day'}
            {best && <> · free <span className="data-value">{toLabel(best.start)}–{toLabel(best.end)}</span></>}
            {ride && <> · <span style={{ color: 'var(--color-blue-text)' }}>ride <span className="data-value">{toLabel(ride.start)}</span></span></>}
          </span>
          <span className="ml-auto flex items-center gap-3">
            {logged
              ? <span style={{ color: 'var(--color-good-text)' }}>Logged at {timeOf(day.loggedAt)}</span>
              : readOnly && <span>Not logged</span>}
            {readOnly || logged
              ? <button onClick={onOpenPlan} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>{readOnly ? 'View day' : 'Edit day'}</button>
              : <button onClick={onOpenPlan} className="btn-primary text-[13px]">Plan my day →</button>}
          </span>
        </div>
        <MiniTimeline wake={wake} bed={effectiveBed} blocks={day.blocks} windows={scores.windows} ride={ride} height={14} />
        {!logged && !readOnly && <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Add your schedule, bedtime and how you feel to unlock today’s readiness.</p>}
      </div>
    </div>
  )
}
