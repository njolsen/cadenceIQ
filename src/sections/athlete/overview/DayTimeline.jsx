import { History, Sunrise, Compass, ListChecks } from 'lucide-react'
import CoachThumbs from '../coach/CoachThumbs'
import CoachTakePanel from './CoachTakePanel'
import { ADHERENCE_STYLE } from '../../analytics/journal'

const muted = { color: 'var(--color-text-muted)' }
const BADGE = { followed: 'var(--color-good)', easier: 'var(--color-medium)', harder: 'var(--color-bad)' }

// One step of the timeline: an icon on the line, a title, then what happened.
function Step({ icon: Icon, title, badge, last = false, children }) {
  return (
    <li className={`relative flex gap-3 ${last ? '' : 'pb-4'}`}>
      {!last && <span aria-hidden="true" className="absolute left-[11px] top-6 bottom-0 w-px" style={{ backgroundColor: 'var(--color-line)' }} />}
      <span className="relative w-6 h-6 rounded-full flex items-center justify-center shrink-0"
        style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}>
        <Icon size={13} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center justify-between gap-2 min-h-[20px]">
          <span className="text-[13px] font-semibold" style={muted}>{title}</span>
          {badge}
        </div>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </li>
  )
}

function Stats({ items }) {
  if (!items?.length) return null
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 data-value text-[12px]" style={muted}>
      {items.map(s => <span key={s.label}>{s.label} <span style={{ color: 'var(--color-text)' }}>{s.value}</span></span>)}
    </div>
  )
}

// The day as one timeline at the top of Today's choices (CIQ-193), like an activity feed:
// yesterday (the ride from our own numbers and how it went against the advice) → this morning
// (the body, form, the plan, the free window, a race: todayStory()'s lines, worded by the AI
// coach while it's on, ride lines in the rules wording) → the coach's call → pick one, the three
// choices below. Each thing is said once: the coach's reasons leave out yesterday and the body.
// yesterday: { status, story: yesterdayStory() | null, onRetry }; today: todayStory() after
// withAiStory(); take: coachTake() | null (no choices: a past day or a day off);
// pick: { picked, busy, onPick, onUndo } for the coach's version.
export default function DayTimeline({ date, readOnly, yesterday, today, take, pick, choosing }) {
  const y = yesterday.story
  const badge = y?.adherence && (
    <span className="text-[12px] font-semibold flex items-center gap-1.5" style={muted}>
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: BADGE[y.adherence] }} />
      {ADHERENCE_STYLE[y.adherence].label}
    </span>
  )
  const aiTag = today.ai && (
    <span className="flex items-center gap-2">
      <CoachThumbs kind="story" refKey={date} text={today.lines[0]} />
      <span className="text-[11px] font-semibold" style={{ color: 'var(--color-blue-text)' }} title="Worded by the AI coach from today's inputs">AI coach</span>
    </span>
  )

  return (
    <ol aria-label="How the day stands" className="pb-4">
      <Step icon={History} title={readOnly ? 'The day before' : 'Yesterday'} badge={badge}>
        {yesterday.status === 'error' ? (
          <p className="text-[14px]" style={muted}>
            Couldn't load yesterday. <button onClick={yesterday.onRetry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
          </p>
        ) : yesterday.status === 'loading' || !y ? (
          <p className="text-[14px]" style={muted}>Loading yesterday…</p>
        ) : (
          <>
            <p className="text-[14px] leading-relaxed">{y.text}</p>
            {y.garmin && <p className="text-[12px]" style={muted}>{y.garmin}</p>}
            <Stats items={y.stats} />
          </>
        )}
      </Step>
      <Step icon={Sunrise} title={readOnly ? 'That morning' : 'This morning'} badge={aiTag} last={!take && !choosing}>
        {today.lines.length
          ? <div className="flex flex-col gap-1">{today.lines.map(l => <p key={l} className="text-[14px] leading-relaxed">{l}</p>)}</div>
          : <p className="text-[14px]" style={muted}>Nothing more to go on yet.</p>}
      </Step>
      {take && (
        <Step icon={Compass} title={take.ai ? 'The coach (AI) says' : 'The coach says'} last={!choosing}>
          <CoachTakePanel take={take} {...pick} />
        </Step>
      )}
      {choosing && <Step icon={ListChecks} title="Pick one for today" last />}
    </ol>
  )
}
