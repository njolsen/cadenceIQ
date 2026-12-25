import { Flag } from 'lucide-react'
import ComingWeeks from './ComingWeeks'
import OverviewCard from './OverviewCard'
import { FitnessLine, WeekBars, HrvLine, CheckDots } from './OverviewCharts'
import { CHECK_IN_ID } from './CheckIn'
import { OPEN_SETTINGS } from '../../../lib/connections'
import TodayBar from './TodayBar'
import FirstRun from './FirstRun'

const openConnections = () => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' }))
// Tell us how you feel: How are you today?, further down the Overview (TodayCheckIn).
const openCheckIn = () => {
  const el = document.getElementById(CHECK_IN_ID)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  el?.querySelector('button')?.focus({ preventScroll: true })
}

// The date, the plan's block and week, the next race in pink.
function WeekHeader({ header }) {
  return (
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
  )
}

// Overview v3 (CIQ-234): the week at a glance. The header (date, the plan's block and week,
// the next race in pink), three cards (Fitness, This week's purpose, Body
// status), the week (children: the stage, CIQ-237) and the today bar with Ride it, which
// comes right under the header on desktop (CIQ-282) and is pinned to the bottom on a phone (room left on its right for the Feedback pill). Every card has its own empty state with one next step.
// header: overviewHeader(); fitness / week / body: the summaries in weekOverview.js;
// today: todayBar(); onOpenCalendar; onBuildPlan / onUploadPlan: the plan flows (CIQ-236);
// todayActions: TodayBar's swap, busy, onPick, onKeep, onUndo (CIQ-241); checkIn: How are you
// today? (TodayCheckIn), drawn in the same navy Today section under the today bar. On a phone the
// bar stays pinned to the bottom and the check-in keeps the section's place in the page.
// firstRun: no rides, no plan and no wearable (CIQ-283): one setup panel (FirstRun) and the
// check-in, instead of the cards, the stage and the today bar.
export default function WeekOverview({ header, fitness, week, body, today, checkedIn = false, firstRun = false, onOpenCalendar, onBuildPlan, onUploadPlan, onCheckIn = null, todayActions = {}, checkIn = null, children }) {
  // Tell us how you feel: the three-tap morning check-in (CIQ-240), else the day's check-in below.
  const tellUs = onCheckIn ?? openCheckIn
  if (firstRun) return (
    <div className="flex flex-col gap-4" data-testid="week-overview">
      <WeekHeader header={header} />
      <FirstRun onConnect={openConnections} onBuildPlan={onBuildPlan} onUploadPlan={onUploadPlan} onCheckIn={tellUs} />
      {checkIn && <section aria-label="Today" data-testid="today-section" className="rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>{checkIn}</section>}
    </div>
  )
  return (
    <div className="flex flex-col gap-4" data-testid="week-overview">
      <WeekHeader header={header} />

      {/* On desktop today comes first (CIQ-282): the ride and the check-in sit right under the header; on a phone the section keeps its place after the cards, with the bar pinned to the bottom */}
      <section aria-label="Today" data-testid="today-section" className="order-last sm:order-none rounded-lg overflow-hidden" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <TodayBar today={today} {...todayActions} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onConnect={openConnections} />
        {checkIn && <div className="sm:border-t" style={{ borderColor: 'rgb(var(--rgb-white) / 0.12)' }}>{checkIn}</div>}
      </section>

      {/* On a phone the cards and the week interleave: this week, the week itself, fitness, body */}
      <div className="contents sm:grid sm:gap-4 sm:grid-cols-3">
        <OverviewCard testId="card-fitness" className="order-3 sm:order-none" title="Fitness"
          answer={fitness.answer} sub={fitness.sub} details={fitness.details}
          picture={fitness.state === 'ok' ? <FitnessLine points={fitness.points} /> : null}
          actions={fitness.rideDays === 0 ? [{ label: 'Connect where you ride', onClick: openConnections }] : []} />
        <OverviewCard tour="glance" testId="card-week" className="order-1 sm:order-none" title="This week's purpose"
          answer={week.answer} sub={week.sub} details={week.details}
          picture={week.hours.some(b => b.hours > 0) ? <WeekBars hours={week.hours} /> : null}
          extra={week.upcoming.length > 0 ? <ComingWeeks weeks={week.upcoming} /> : null}
          actions={week.state === 'none' ? [{ label: 'Build my plan', onClick: onBuildPlan }, { label: 'Upload my plan', onClick: onUploadPlan }] : []} />
        <OverviewCard testId="card-body" className="order-4 sm:order-none" title="Body status"
          answer={body.answer} sub={body.sub} details={body.details}
          picture={body.points.some(p => p.hrv != null) ? <HrvLine points={body.points} band={body.band} />
            : body.state === 'checkin' ? <CheckDots checks={body.checks} /> : null}
          actions={body.state === 'none' ? [{ label: 'Tell us how you feel', onClick: tellUs }, { label: 'Connect a wearable', onClick: openConnections }]
            : body.state === 'checkin' ? [...(checkedIn ? [] : [{ label: 'Check in for today', onClick: tellUs }]), { label: 'Connect a wearable', onClick: openConnections }] : []} />
      </div>

      <div className="order-2 sm:order-none">{children}</div>
    </div>
  )
}
