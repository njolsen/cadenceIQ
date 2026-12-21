import { useState } from 'react'
import DayNav from './DayNav'
import ScoreBuild from './ScoreBuild'
import CheckIn from './CheckIn'
import { scoreColor, readinessLabel } from './readiness'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const TONE = { good: 'var(--color-good)', medium: 'var(--color-medium)', bad: 'var(--color-bad)', neutral: 'var(--color-white)' }

function Ring({ readiness, estimated, size }) {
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
        <span className="text-[11px] mt-1" style={{ color: soft(0.7) }}>{estimated ? 'estimated' : 'ready'}</span>
      </div>
    </div>
  )
}

// The inputs behind the advice and what would change it (CIQ-21), opened from "Why?".
function WhyPanel({ factors, changes }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 pt-4" style={{ borderTop: `1px solid ${soft(0.12)}` }}>
      <div>
        <p className="text-[13px] font-semibold mb-1.5" style={{ color: soft(0.6) }}>Why this advice</p>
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
          <p className="text-[13px] font-semibold mb-1.5" style={{ color: soft(0.6) }}>What would change it</p>
          <ul className="space-y-1">
            {changes.map(c => (
              <li key={c} className="text-[13px]" style={{ color: soft(0.8) }}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// What sits under the headline: the readiness label, and a wearable that's loading or failed.
// No wearable says nothing here: it's optional and nothing counts against it (CIQ-167).
function Subline({ scores, whoopState, onRetryWhoop }) {
  const parts = [readinessLabel(scores.readiness)]
  const link = { color: 'var(--color-blue)' }
  return (
    <span>
      {parts.join(' · ')}
      {whoopState === 'loading' && ' · Loading Whoop…'}
      {whoopState === 'error' && <> · Couldn't load Whoop. <button onClick={onRetryWhoop} className="font-semibold underline" style={link}>Retry</button></>}
      {whoopState === 'past' && ' · No Whoop recovery saved'}
    </span>
  )
}

// The Overview's opening (CIQ-82): the day, the readiness ring and today's call, how the score
// is built and how the rider is today (CIQ-122: always scored, no log step). What happened
// yesterday and what it means for today moved into the timeline under it (CIQ-193). Past days
// are read-only. headline: todayStory().headline; why: { factors, changes } | null;
// nav: DayNav props; save(patch): today's day.
export default function StoryHeader({ day, scores, whoopState, readOnly, headline, why, nav, save, onRetryWhoop, onOpenSchedule }) {
  const [whyOpen, setWhyOpen] = useState(false)

  return (
    <div className="card overflow-hidden">
      <div className="px-5 sm:px-7 pt-4 pb-5 flex flex-col gap-5" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <DayNav {...nav} dark />

        <div className="flex items-center gap-4 sm:gap-5" data-tour="ring">
          <div className="sm:hidden"><Ring readiness={scores.readiness} estimated={scores.cap?.key === 'noData'} size={72} /></div>
          <div className="hidden sm:block"><Ring readiness={scores.readiness} estimated={scores.cap?.key === 'noData'} size={104} /></div>
          <div className="min-w-0 flex flex-col gap-1.5">
            <h2 className="text-[22px] sm:text-[30px] font-semibold leading-tight tracking-tight">{headline}</h2>
            <p className="text-[14px]" style={{ color: soft(0.75) }}>
              <Subline scores={scores} whoopState={whoopState} onRetryWhoop={onRetryWhoop} />
              {why && <> · <button onClick={() => setWhyOpen(o => !o)} aria-expanded={whyOpen} className="font-semibold" style={{ color: 'var(--color-blue)' }}>{whyOpen ? 'Hide why' : 'Why?'}</button></>}
            </p>
            <ScoreBuild scores={scores} wearable={whoopState !== 'disconnected'} />
          </div>
        </div>

        <CheckIn day={day} bookedHours={scores.bookedHours} readOnly={readOnly} save={save} onOpenSchedule={onOpenSchedule} />

        {why && whyOpen && <WhyPanel factors={why.factors} changes={why.changes} />}
      </div>
    </div>
  )
}
