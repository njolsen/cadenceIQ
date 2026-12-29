import { useEffect, useState } from 'react'
import { Activity, CalendarRange, ChevronDown, Flag, HeartPulse } from 'lucide-react'
import { minutesText } from './todayPlan'
import ComingWeeks from './ComingWeeks'
import OverviewCard from './OverviewCard'
import { FitnessLine, WeekBars, HrvLine, CheckDots } from './OverviewCharts'
import { CHECK_IN_ID } from './CheckIn'
import { OPEN_SETTINGS } from '../../../lib/connections'
import TodayBar from './TodayBar'
import FirstRun from './FirstRun'
import NextRaceCard from './NextRaceCard'
import { openCheckIn } from './checkInLine'
import { APP_LAYOUT } from '../../../lib/native'

const openConnections = () => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: 'connections' }))
// Tell us how you feel: How are you today?, further down the Overview (TodayCheckIn).
const toCheckIn = () => {
  openCheckIn(CHECK_IN_ID)
  document.querySelector(`#${CHECK_IN_ID} button`)?.focus({ preventScroll: true })
}

// The date, the plan's block and week, the next race in pink.
function WeekHeader({ header, raceCard = false }) {
  return (
    <header className="order-first sm:order-none flex items-end justify-between gap-3 flex-wrap px-1">
      <div>
        <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{header.date}</p>
        <h2 className="text-[24px] sm:text-[30px] font-bold leading-tight tracking-tight">{header.title}</h2>
      </div>
      {header.race && (
        <p className={`flex items-center gap-1.5 text-[14px] font-semibold ${raceCard ? 'sm:hidden' : ''}`} style={{ color: 'var(--color-pink-text)' }}>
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
// children: the stage, or a function of what the app adds to it (CIQ-308: { chips, footer }).
export default function WeekOverview({ header, fitness, week, body, today, checkedIn = false, firstRun = false, onOpenCalendar, onBuildPlan, onUploadPlan, onCheckIn = null, todayActions = {}, checkIn = null, children }) {
  // Tell us how you feel: the three-tap morning check-in (CIQ-240), else the day's check-in below.
  const tellUs = onCheckIn ?? toCheckIn
  // The app keeps How are you today? out of sight until it's opened (CIQ-308): from the today
  // strip's How are you?, or anything else that opens the check-in (openCheckIn()).
  const [checkShown, setCheckShown] = useState(false)
  useEffect(() => {
    if (!APP_LAYOUT) return undefined
    const toggled = e => { if (e.target?.id === CHECK_IN_ID) setCheckShown(e.target.open) }
    document.addEventListener('toggle', toggled, true)
    return () => document.removeEventListener('toggle', toggled, true)
  }, [])
  if (firstRun) return (
    <div className="flex flex-col gap-4" data-testid="week-overview">
      <WeekHeader header={header} />
      <FirstRun onConnect={openConnections} onBuildPlan={onBuildPlan} onUploadPlan={onUploadPlan} onCheckIn={tellUs} />
      {checkIn && <section aria-label="Today" data-testid="today-section" className="today-hero">{checkIn}</section>}
    </div>
  )
  const compact = APP_LAYOUT
  const stageOf = extra => (typeof children === 'function' ? children(extra) : children)
  const fitnessCard = (
        <OverviewCard testId="card-fitness" compact={compact} className={compact ? '' : 'order-3 sm:order-none'} title="Fitness" icon={Activity}
          answer={fitness.answer} sub={fitness.sub} details={fitness.details}
          picture={fitness.state === 'ok' ? <FitnessLine points={fitness.points} /> : null}
          actions={fitness.rideDays === 0 ? [{ label: 'Connect where you ride', onClick: openConnections }] : []} />
  )
  const weekCard = (
        <OverviewCard tour="glance" testId="card-week" compact={compact} className={compact ? '' : 'order-1 sm:order-none'} title="This week's purpose" icon={CalendarRange}
          answer={week.answer} sub={week.sub} details={week.details}
          picture={week.hours.some(b => b.hours > 0) ? <WeekBars hours={week.hours} /> : null}
          extra={week.upcoming.length > 0 ? <ComingWeeks weeks={week.upcoming} /> : null}
          actions={week.state === 'none' ? [{ label: 'Build my plan', onClick: onBuildPlan }, { label: 'Upload my plan', onClick: onUploadPlan }] : []} />
  )
  const bodyCard = (
        <OverviewCard testId="card-body" compact={compact} className={compact ? '' : 'order-4 sm:order-none'} title="Body status" icon={HeartPulse}
          answer={body.answer} sub={body.sub} details={body.details}
          picture={body.points.some(p => p.hrv != null) ? <HrvLine points={body.points} band={body.band} />
            : body.state === 'checkin' ? <CheckDots checks={body.checks} /> : null}
          actions={body.state === 'none' ? [{ label: 'Tell us how you feel', onClick: tellUs }, { label: 'Connect a wearable', onClick: openConnections }]
            : body.state === 'checkin' ? [...(checkedIn ? [] : [{ label: 'Check in for today', onClick: tellUs }]), { label: 'Connect a wearable', onClick: openConnections }] : []} />
  )
  const todaySection = (
      <section aria-label="Today" data-testid="today-section" className={compact ? 'rounded-lg overflow-hidden' : `today-hero order-last sm:order-none ${header.race ? 'sm:col-span-8' : 'sm:col-span-12'}`} style={compact ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' } : undefined}>
        <TodayBar today={today} {...todayActions} pinned={!compact} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onConnect={openConnections}
          onHowAreYou={compact && checkIn && !checkShown ? toCheckIn : null} />
        {checkIn && <div className={compact ? `border-t ${checkShown ? '' : 'hidden'}` : 'sm:border-t'} style={{ borderColor: 'rgb(var(--rgb-white) / 0.12)' }}>{checkIn}</div>}
      </section>
  )

  // The iPhone app (CIQ-306, stage first since CIQ-308): today as one line, then the week's stage
  // as the hero (the block and hours as chips; next week and Week details, which folds open the
  // week's purpose, at its foot), then Fitness and Body side by side. No date header: the top bar
  // and the stage say it.
  if (compact) {
    const next = week.upcoming[0]
    const chips = [
      week.state === 'ok' ? `${header.title === 'This week' ? '' : `${header.title} · `}${week.answer}` : null,
      week.state === 'ok' ? week.sub.split(' · ')[0] : null,
      header.race ? `${header.race.name} ${header.race.days === 0 ? 'today' : `in ${header.race.days}d`}` : null,
    ].filter(Boolean)
    const footer = week.state === 'none' ? null : (
      <details className="group border-t pt-1" style={{ borderColor: 'var(--color-line)' }} data-testid="week-details">
        <summary className="min-h-[40px] flex items-center gap-2 cursor-pointer list-none text-[13px] [&::-webkit-details-marker]:hidden">
          <span className="flex-1 min-w-0 truncate" style={{ color: 'var(--color-text-muted)' }} data-testid="next-week">
            {next ? <>{next.label} <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{next.type}{next.hours > 0 ? ` · ${minutesText(Math.round(next.hours * 60))}` : ''}</span></> : null}
          </span>
          <span className="shrink-0 inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--color-blue-text)' }}>
            Week details <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden="true" />
          </span>
        </summary>
        <div className="pb-2 space-y-3" data-testid="card-week">
          <div>
            <p className="text-[17px] font-bold leading-tight">{week.answer}</p>
            <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{week.sub}</p>
          </div>
          {week.hours.some(b => b.hours > 0) && <WeekBars hours={week.hours} />}
          {week.upcoming.length > 0 && <ComingWeeks weeks={week.upcoming} />}
          {week.details.length > 0 && (
            <ul className="space-y-1">{week.details.map(d => <li key={d} className="text-[13px]" style={{ color: 'var(--color-icon)' }}>{d}</li>)}</ul>
          )}
          <button onClick={onOpenCalendar} className="text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Open calendar</button>
        </div>
      </details>
    )
    return (
      <div className="flex flex-col gap-3" data-testid="week-overview">
        {todaySection}
        {week.state === 'none' && weekCard}
        {stageOf({ chips, footer })}
        <div className="grid grid-cols-2 gap-3" data-testid="overview-pair">{fitnessCard}{bodyCard}</div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-5" data-testid="week-overview">
      <WeekHeader header={header} raceCard />

      {/* Three full-width rows on a larger screen (CIQ-322): today first (CIQ-282) with the next race beside it, then the week's stage, then the three answers. On a phone the section keeps its place after the cards, with the bar pinned to the bottom */}
      <div className="contents sm:grid sm:gap-5 sm:grid-cols-12">
        {todaySection}
        {header.race && <NextRaceCard race={header.race} />}
      </div>

      <div className="order-2 sm:order-1">{stageOf({})}</div>

      {/* On a phone the cards and the week interleave: this week, the week itself, fitness, body */}
      <div className="contents sm:grid sm:gap-5 sm:grid-cols-3 sm:order-2">
        {fitnessCard}
        {weekCard}
        {bodyCard}
      </div>
    </div>
  )
}
