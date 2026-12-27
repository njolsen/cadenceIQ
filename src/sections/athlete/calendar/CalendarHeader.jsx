import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Flag } from 'lucide-react'
import { APP_LAYOUT } from '../../../lib/native'
import BottomSheet from '../../../components/BottomSheet'
import { nextRace } from '../../../lib/races'
import { PHASE_COLORS, planWeek } from '../season/seasonPlan'
import { weekTarget } from '../season/weekTarget'
import { weekStart } from '../overview/recap'
import SeasonArc from '../season/SeasonArc'
import SeasonPlanStrip from '../season/SeasonPlanStrip'
import NextSeasonModal from '../season/NextSeasonModal'
import { nextSeasonDue } from '../season/nextSeason'
import PlanBar from './PlanBar'
import PlanBox from './PlanBox'
import { planProgress } from './planProgress'
import { pathGap } from '../../../lib/ctlPath'

const muted = { color: 'var(--color-text-muted)' }
const link = { color: 'var(--color-blue-text)' }
const OPEN_KEY = 'ciq_calendar_header_open'
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// The calendar's header (CIQ-101): one line on the season, this week, the plan and the next race,
// over a thin strip of the season's weeks and the plan's own line (PlanBox, CIQ-225), so the
// calendar starts high on the screen. plan: the
// season's weeks: the active training plan's (CIQ-222: planSeason()), else the season plan's.
// Details opens the season arc, the one plan strip (Edit plan / Edit targets, forecasts) and the
// target CTL; the plan's name, week, next key session and Remove plan are on the plan's line;
// the choice is remembered on this browser.
// From 4 weeks before the season ends it offers Set up next season (CIQ-144: NextSeasonModal;
// usual = usualWeek() for the proposal, onStartNextSeason(next) → true when saved).
// ctl: today's fitness; with the plan's target CTL path (CIQ-184) the line says how far off it
// today is, and the plan bar sets it (onSaveCtlTarget(path) → true when saved).
export default function CalendarHeader({ seasonData, plan, forecasts, trainingPlan, workouts, activityByDate, today, usual, ctl, onSaveCtlTarget,
  onStartNextSeason, onOpenSeason, onEditPlan, onRemovePlan, onBuildPlan, onUploadPlan, onPlanGuide }) {
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) === '1')
  const toggle = () => setOpen(o => { localStorage.setItem(OPEN_KEY, o ? '0' : '1'); return !o })

  const week = planWeek(plan, today)
  // This week's one target (CIQ-141): the uploaded plan's, else the season plan's.
  const target = weekTarget({ monday: weekStart(today), seasonWeeks: plan.weeks, trainingPlan })
  const doneTss = useMemo(() => {
    const start = week || target ? weekStart(today) : null
    if (!start) return null
    return Math.round(Object.entries(activityByDate)
      .filter(([d]) => d >= start && d <= today)
      .reduce((s, [, rides]) => s + rides.reduce((t, r) => t + (r.est_tss || 0), 0), 0))
  }, [activityByDate, week, target, today])
  const rides = useMemo(() => Object.values(activityByDate).flat(), [activityByDate])
  const progress = trainingPlan ? planProgress({ plan: trainingPlan, workouts, rides, day: today }) : null
  const race = nextRace(seasonData.races, today)
  const gap = pathGap(trainingPlan?.ctlTarget, today, ctl)
  const season = seasonData.season
  const [nextOpen, setNextOpen] = useState(false)
  const offerNext = onStartNextSeason && nextSeasonDue(season, today, seasonData.races) ? () => setNextOpen(true) : null

  const [sheet, setSheet] = useState(false)
  const strip = withDates => plan.weeks?.length > 0 && (
    <div>
      <div className="flex gap-px mt-2" role="img" data-testid={withDates ? 'season-strip-full' : undefined}
        aria-label={plan.blocks.map(b => `${b.label} ${b.weeks} week${b.weeks === 1 ? '' : 's'}`).join(', ')}>
        {plan.weeks.map(w => (
          <span key={w.start} className={`flex-1 ${withDates ? 'h-2.5' : 'h-1.5'} rounded-sm`}
            title={`${w.label} ${w.blockWeek} · ${shortDate(w.start)}${w.tss != null ? ` · ${w.tss} TSS` : ''}`}
            style={{
              backgroundColor: PHASE_COLORS[w.phase], opacity: w.easeOff ? 0.55 : 1,
              outline: w.start === week?.start ? '1.5px solid var(--color-navy)' : 'none', outlineOffset: 1,
            }} />
        ))}
      </div>
      {withDates && (
        <div className="flex justify-between mt-1 text-[11px] data-value" style={muted}>
          <span>{shortDate(plan.weeks[0].start)}</span><span>{shortDate(plan.weeks.at(-1).start)}</span>
        </div>
      )}
    </div>
  )

  const details = (
    <div className="flex flex-col gap-2.5 pt-3 mt-2.5" style={{ borderTop: 'var(--border)' }}>
      <SeasonArc seasonData={seasonData} onSetupSeason={onOpenSeason} />
      <SeasonPlanStrip plan={plan} target={target} forecasts={forecasts} activityByDate={activityByDate} today={today}
        onEdit={onEditPlan} onOpenRaces={onOpenSeason} onNextSeason={offerNext} compact />
      {trainingPlan === null && (
        <p className="pt-2.5 text-[13px]" style={{ ...muted, borderTop: 'var(--border)' }}>
          Have a plan from a coach or an app? <button onClick={onPlanGuide} className="font-semibold" style={link}>How to make a plan file</button> shows the format, a prompt for any AI chat and a template.
        </p>
      )}
      {trainingPlan && (
        <PlanBar plan={trainingPlan} races={seasonData.races ?? []} today={today} ctl={ctl} onSaveCtlTarget={onSaveCtlTarget} />
      )}
    </div>
  )

  // The iPhone app (CIQ-308): one tappable line (this week's block and TSS, the next race) over
  // the season's weeks; the rest opens in the Season sheet, so the calendar starts high.
  if (APP_LAYOUT) return (
    <>
      <button type="button" onClick={() => setSheet(true)} data-testid="season-line" aria-haspopup="dialog"
        className="card mb-2 w-full px-3 py-2 text-left block">
        <span className="flex items-center gap-2 text-[13px] min-w-0">
          <span className="min-w-0 truncate">
            {season ? (
              <><span className="font-semibold">{week ? `${week.label} wk ${week.blockWeek}/${week.blockWeeks}` : 'Season'}</span>
                {doneTss != null && <span style={muted}> · <span className="data-value">{doneTss}</span> TSS</span>}</>
            ) : <span className="font-semibold" style={link}>Set up your season</span>}
          </span>
          {race && (
            <span className="shrink-0 font-semibold" style={{ color: 'var(--color-pink-text)' }}>
              {race.name} · <span className="data-value">{race.days === 0 ? 'today' : `${race.days}d`}</span>
            </span>
          )}
          <ChevronRight size={16} aria-hidden="true" className="ml-auto shrink-0" style={muted} />
        </span>
        {strip(false)}
      </button>
      {sheet && (
        <BottomSheet title={season ? `Season · ${shortDate(season.start)} – ${shortDate(season.end)}` : 'Season'} onClose={() => setSheet(false)} testId="season-sheet">
          <div className="max-h-[70vh] overflow-y-auto space-y-3 text-[13px]">
            {strip(true)}
            {week && (
              <p style={muted}>
                <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{week.label}</span> · week {week.blockWeek} of {week.blockWeeks}{week.easeOff ? ', easier' : ''}
                {doneTss != null && <> · <span className="data-value">{doneTss}</span>{target && <> / <span className="data-value">{target.tss}</span></>} TSS this week</>}
              </p>
            )}
            {gap && <p style={muted}>CTL <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{gap.ctl}</span> · {gap.text}</p>}
            <div className="pt-2" style={{ borderTop: 'var(--border)' }}>
              <p className="label">Training plan</p>
              <PlanBox plan={trainingPlan} progress={progress} workouts={workouts} activityByDate={activityByDate} today={today}
                onRemovePlan={onRemovePlan} onBuildPlan={() => { setSheet(false); onBuildPlan() }} onUploadPlan={() => { setSheet(false); onUploadPlan() }} />
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <button type="button" className="btn-ghost border-thin w-full py-2 font-semibold" style={link} onClick={() => { setSheet(false); onOpenSeason() }}>
                {season ? 'Season and races' : 'Set up your season'}
              </button>
              {offerNext && <button type="button" className="btn-ghost border-thin w-full py-2 font-semibold" style={link} onClick={() => { setSheet(false); offerNext() }}>Set up next season</button>}
              <button type="button" onClick={toggle} aria-expanded={open} className="w-full py-2 font-semibold inline-flex items-center justify-center gap-1" style={muted}>
                Plan details and target CTL
                <ChevronDown size={14} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
              </button>
            </div>
            {open && details}
          </div>
        </BottomSheet>
      )}
      {nextOpen && (
        <NextSeasonModal season={season} races={seasonData.races ?? []} usual={usual} today={today}
          onStart={onStartNextSeason} onClose={() => setNextOpen(false)} />
      )}
    </>
  )

  return (
    <div className="card mb-3 px-5 py-2.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
        {season ? (
          <span className="flex items-baseline gap-2">
            <span className="font-semibold">{week ? week.label : 'Season'}</span>
            {week && <span style={muted}>week {week.blockWeek} of {week.blockWeeks}{week.easeOff ? ', easier' : ''}</span>}
            {!week && <span style={muted}>{shortDate(season.start)} – {shortDate(season.end)}</span>}
            {offerNext && <button onClick={offerNext} className="font-semibold" style={link}>Set up next season</button>}
          </span>
        ) : (
          <button onClick={onOpenSeason} className="btn-ghost border-thin text-[13px] px-3 py-1 font-semibold" style={link}>Set up your season</button>
        )}
        {doneTss != null && (
          <span style={muted} title={target?.source === 'plan' ? 'Training stress this week so far, against your plan\'s target' : 'Training stress this week so far, against the season plan\'s target'}>
            <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{doneTss}</span>
            {target && <> / <span className="data-value">{target.tss}</span></>} TSS this week{target?.source === 'plan' && ' (plan)'}
          </span>
        )}
        {gap && (
          <span style={muted} title={`Fitness (CTL) today against the path to your target of ${trainingPlan.ctlTarget.target}`}>
            CTL <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{gap.ctl}</span> · {gap.text}
          </span>
        )}
        {race && (
          <span className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--color-pink-text)' }}>
            <Flag size={13} aria-hidden="true" />
            <span>{race.name} {race.days === 0 ? 'today' : race.days === 1 ? 'tomorrow' : <>in <span className="data-value">{race.days}</span> days</>}</span>
          </span>
        )}
        <span className="ml-auto flex items-center gap-4">
          {season && <button onClick={onOpenSeason} className="font-semibold" style={link}>Season and races</button>}
          <button onClick={toggle} aria-expanded={open} className="flex items-center gap-1 font-medium" style={muted}>
            {open ? 'Less' : 'Details'}
            <ChevronDown size={14} aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms' }} />
          </button>
        </span>
      </div>
      {!open && strip(false)}
      <PlanBox plan={trainingPlan} progress={progress} workouts={workouts} activityByDate={activityByDate} today={today}
        onRemovePlan={onRemovePlan} onBuildPlan={onBuildPlan} onUploadPlan={onUploadPlan} />
      {open && details}
      {nextOpen && (
        <NextSeasonModal season={season} races={seasonData.races ?? []} usual={usual} today={today}
          onStart={onStartNextSeason} onClose={() => setNextOpen(false)} />
      )}
    </div>
  )
}
