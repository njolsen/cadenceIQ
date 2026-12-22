import { useState } from 'react'
import DayNav from './DayNav'
import CheckIn from './CheckIn'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const TONE = { good: 'var(--color-good)', medium: 'var(--color-medium)', bad: 'var(--color-bad)', neutral: 'var(--color-white)' }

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

// What sits under the headline (CIQ-234: no readiness score any more): a wearable that's loading or failed.
// No wearable says nothing here: it's optional and nothing counts against it (CIQ-167).
function Subline({ whoopState, onRetryWhoop }) {
  const link = { color: 'var(--color-blue)' }
  return (
    <span>
      {whoopState === 'loading' && 'Loading Whoop… · '}
      {whoopState === 'error' && <>Couldn't load Whoop. <button onClick={onRetryWhoop} className="font-semibold underline" style={link}>Retry</button> · </>}
      {whoopState === 'past' && 'No Whoop recovery saved · '}
    </span>
  )
}

// The Overview's day detail (CIQ-82): the day and today's call (the readiness ring and how the score
// is built left the Overview in CIQ-234), and how the rider is today (CIQ-122). What happened
// yesterday and what it means for today moved into the timeline under it (CIQ-193). Past days
// are read-only. headline: todayStory().headline; why: { factors, changes } | null;
// nav: DayNav props; save(patch): today's day.
export default function StoryHeader({ day, scores, whoopState, readOnly, headline, why, nav, save, onRetryWhoop, onOpenSchedule }) {
  const [whyOpen, setWhyOpen] = useState(false)

  return (
    <div className="card overflow-hidden">
      <div className="px-5 sm:px-7 pt-4 pb-5 flex flex-col gap-5" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <DayNav {...nav} dark />

        <div className="flex items-center gap-4 sm:gap-5">
          <div className="min-w-0 flex flex-col gap-1.5">
            <h2 className="text-[22px] sm:text-[30px] font-semibold leading-tight tracking-tight">{headline}</h2>
            <p className="text-[14px]" style={{ color: soft(0.75) }}>
              <Subline whoopState={whoopState} onRetryWhoop={onRetryWhoop} />
              {why && <><button onClick={() => setWhyOpen(o => !o)} aria-expanded={whyOpen} className="font-semibold" style={{ color: 'var(--color-blue)' }}>{whyOpen ? 'Hide why' : 'Why?'}</button></>}
            </p>
          </div>
        </div>

        <CheckIn day={day} bookedHours={scores.bookedHours} readOnly={readOnly} save={save} onOpenSchedule={onOpenSchedule} />

        {why && whyOpen && <WhyPanel factors={why.factors} changes={why.changes} />}
      </div>
    </div>
  )
}
