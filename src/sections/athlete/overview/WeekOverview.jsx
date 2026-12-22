import { Flag, Play } from 'lucide-react'
import OverviewCard from './OverviewCard'
import { FitnessLine, WeekBars, HrvLine, CheckDots } from './OverviewCharts'
import { CHECK_IN_ID } from './CheckIn'
import { OPEN_SETTINGS } from '../../../lib/connections'
import { rideable, startRide } from '../../../lib/ride/ride'
import { todayIso } from '../../../lib/dates'

const openConnections = () => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' }))
// Tell us how you feel: the day's check-in, further down the Overview.
const openCheckIn = () => {
  const el = document.getElementById(CHECK_IN_ID)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  el?.querySelector('button')?.focus({ preventScroll: true })
}

// Overview v3 (CIQ-234): the week at a glance. The header (date, the plan's block and week,
// the next race in pink), three cards (am I getting fitter, what is this week for, how is my
// body taking it), the week (children: the stage, CIQ-237), then the today bar with Ride it,
// pinned to the bottom on a phone (room left on its right for the Feedback pill). Every card has its own empty state with one next step.
// header: overviewHeader(); fitness / week / body: the summaries in weekOverview.js;
// today: todayBar(); onOpenCalendar; onBuildPlan / onUploadPlan: the plan flows (CIQ-236).
export default function WeekOverview({ header, fitness, week, body, today, checkedIn = false, onOpenCalendar, onBuildPlan, onUploadPlan, onCheckIn = null, children }) {
  // Tell us how you feel: the three-tap morning check-in (CIQ-240), else the day's check-in below.
  const tellUs = onCheckIn ?? openCheckIn
  return (
    <div className="flex flex-col gap-4 pb-24 sm:pb-0" data-testid="week-overview">
      <header className="order-first sm:order-none flex items-end justify-between gap-3 flex-wrap px-1">
        <div>
          <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{header.date}</p>
          <h2 className="text-[24px] sm:text-[30px] font-bold leading-tight tracking-tight">{header.title}</h2>
        </div>
        {header.race && (
          <p className="flex items-center gap-1.5 text-[14px] font-semibold" style={{ color: 'var(--color-pink-text)' }}>
            <Flag size={15} strokeWidth={1.75} aria-hidden="true" />
            {header.race.name} {header.race.days === 0 ? 'today' : `in ${header.race.days} day${header.race.days === 1 ? '' : 's'}`}
          </p>
        )}
      </header>

      {/* On a phone the cards and the week interleave: this week, the week itself, fitness, body */}
      <div className="contents sm:grid sm:gap-4 sm:grid-cols-3">
        <OverviewCard dark testId="card-fitness" className="order-3 sm:order-none" question="Am I getting fitter?"
          answer={fitness.answer} sub={fitness.sub} details={fitness.details}
          picture={fitness.state === 'ok' ? <FitnessLine points={fitness.points} /> : null}
          actions={fitness.state === 'none' ? [{ label: 'Connect where you ride', onClick: openConnections }] : []} />
        <OverviewCard tour="glance" testId="card-week" className="order-1 sm:order-none" question="What is this week for?"
          answer={week.answer} sub={week.sub} details={week.details}
          picture={week.hours.some(b => b.hours > 0) ? <WeekBars hours={week.hours} /> : null}
          actions={week.state === 'none' ? [{ label: 'Build my plan', onClick: onBuildPlan }, { label: 'Upload my plan', onClick: onUploadPlan }] : []} />
        <OverviewCard testId="card-body" className="order-4 sm:order-none" question="How is my body taking it?"
          answer={body.answer} sub={body.sub} details={body.details}
          picture={body.points.some(p => p.hrv != null) ? <HrvLine points={body.points} band={body.band} />
            : body.state === 'checkin' ? <CheckDots checks={body.checks} /> : null}
          actions={body.state === 'none' ? [{ label: 'Tell us how you feel', onClick: tellUs }, { label: 'Connect a wearable', onClick: openConnections }]
            : body.state === 'checkin' ? [...(checkedIn ? [] : [{ label: 'Check in for today', onClick: tellUs }]), { label: 'Connect a wearable', onClick: openConnections }] : []} />
      </div>

      <div className="order-2 sm:order-none">{children}</div>

      <div className="order-last sm:order-none"><TodayBar today={today} onOpenCalendar={onOpenCalendar} /></div>
    </div>
  )
}

// Today's session and Ride it (CIQ-234; the states and the fatigue line come with CIQ-241).
function TodayBar({ today, onOpenCalendar }) {
  const canRide = today.workout && rideable(today.workout)
  return (
    <div data-testid="today-bar" className="fixed sm:static bottom-0 inset-x-0 z-20 sm:z-auto sm:rounded-lg pl-4 pr-28 sm:px-6 py-3 sm:py-4 flex items-center gap-3"
      style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>Today</p>
        <p className="text-[15px] sm:text-[17px] font-bold truncate">{today.name}{today.length ? ` · ${today.length}` : ''}</p>
      </div>
      {canRide ? (
        <button onClick={() => startRide({ name: today.name, blocks: today.workout.blocks, tss: today.workout.tss, date: todayIso() })} className="btn-primary shrink-0 flex items-center gap-2 px-5 py-2.5 text-[14px] font-semibold">
          <Play size={16} strokeWidth={1.75} aria-hidden="true" /> Ride it
        </button>
      ) : today.state === 'none' ? (
        <button onClick={onOpenCalendar} className="shrink-0 text-[14px] font-semibold" style={{ color: 'var(--color-blue)' }}>Open calendar</button>
      ) : null}
    </div>
  )
}
