import { useMemo } from 'react'
import { useFeature } from '../../../hooks/useTier'
import { PHASE_COLORS, planWeek, nextARace } from './seasonPlan'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// The season plan under the season arc (CIQ-36): this week's block, done vs target TSS, the
// next A race, and every block as a strip (weeks coloured by phase, this week outlined).
// plan: seasonPlan() result; forecasts: raceForecasts() by race id (CIQ-37: the next A race's
// race-day form); target: weekTarget() for this week (CIQ-141: an uploaded plan's target
// replaces the season's); onEdit opens the season's Plan tab, onOpenRaces its race list;
// onNextSeason, set from 4 weeks before the season ends, offers Set up next season (CIQ-144).
// An active training plan is the season's plan (CIQ-222: planSeason()): the strip is titled
// Training plan, shows its phases, and Edit targets opens its weeks. compact: in the calendar
// header, whose line already says the week and its TSS.
export default function SeasonPlanStrip({ plan, target = null, forecasts = {}, activityByDate, today, onEdit, onOpenRaces, onNextSeason, compact = false }) {
  const forecastOn = useFeature('raceForecast').can // Base (CIQ-158); the Overview's race line stays on every plan
  const week = planWeek(plan, today)
  const doneTss = useMemo(() => {
    if (!week) return 0
    return Math.round(Object.entries(activityByDate)
      .filter(([d]) => d >= week.start && d <= today)
      .reduce((s, [, rides]) => s + rides.reduce((t, r) => t + (r.est_tss || 0), 0), 0))
  }, [activityByDate, week, today])

  if (plan.status === 'no-season') return null
  const nextButton = onNextSeason && (
    <button onClick={onNextSeason} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Set up next season</button>
  )
  if (plan.status === 'no-a-race') {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] mt-2.5 pt-2.5" style={{ borderTop: 'var(--border)' }}>
        <span className="section-title">Season plan</span>
        <span style={muted}>Mark a race as an A race and your base, build, peak and taper blocks are laid out back from it.</span>
        <span className="sm:ml-auto flex gap-3">
          {nextButton}
          <button onClick={onOpenRaces} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Open my races</button>
        </span>
      </div>
    )
  }

  const fromPlan = plan.source === 'plan'
  const next = nextARace(plan, today)
  const form = next && forecastOn ? forecasts[next.id] : null
  return (
    <div className="mt-2.5 pt-2.5" style={{ borderTop: 'var(--border)' }}>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] mb-2">
        <span className="section-title">{fromPlan ? 'Training plan' : 'Season plan'}</span>
        {week ? (
          compact ? <span style={muted}>{week.focus}</span> : (
            <span>
              <span className="font-semibold">{week.label}</span>
              <span style={muted}> · week {week.blockWeek} of {week.blockWeeks}{week.easeOff ? ', easier week' : ''} · {week.focus}</span>
            </span>
          )
        ) : (
          today < plan.weeks[0].start ? <span style={muted}>Starts {shortDate(plan.weeks[0].start)}</span>
            : nextButton || <span style={muted}>Season over</span>
        )}
        {week && nextButton}
        {week && !compact && (target ? (
          <span style={muted} title={target.source === 'plan' ? 'Training stress this week so far, against your plan\'s target' : 'Training stress this week so far, against the season plan\'s target'}>
            <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{doneTss}</span>
            {' / '}<span className="data-value">{target.tss}</span> TSS this week{target.source === 'plan' && ' (plan)'}
          </span>
        ) : !fromPlan && (
          <button onClick={onEdit} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Set your usual week for weekly targets</button>
        ))}
        {next && (
          <span style={muted}>
            → <span className="font-semibold" style={{ color: 'var(--color-pink-text)' }}>{next.name}</span>{' '}
            {next.days === 0 ? 'today' : next.days === 1 ? 'tomorrow' : `in ${next.days} days`}
            {form && form.status !== 'unknown' && <>{' · '}
              <button onClick={onOpenRaces} title="Projected form on race morning: open the race for why"
                className="font-semibold" style={{ color: form.status === 'good' ? 'var(--color-good-text)' : 'var(--color-medium-text)' }}>
                form {form.tsb > 0 ? '+' : ''}{form.tsb}{form.status === 'good' ? '' : form.status === 'fatigued' ? ', too tired' : ', too fresh'}
              </button>
            </>}
          </span>
        )}
        <button onClick={onEdit} className="ml-auto text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>{fromPlan ? 'Edit targets' : 'Edit plan'}</button>
      </div>
      <div className="flex gap-[3px]" role="img" aria-label={plan.blocks.map(b => `${b.label} ${b.weeks} week${b.weeks === 1 ? '' : 's'}`).join(', ')}>
        {plan.blocks.map(b => (
          <div key={b.start} className="min-w-0" style={{ flexGrow: b.weeks, flexBasis: 0 }}>
            <div className="flex gap-px">
              {plan.weeks.filter(w => w.start >= b.start && w.end <= b.end).map(w => {
                const current = w.start === week?.start
                return (
                  <span key={w.start} className="flex-1 h-2 rounded-sm"
                    title={`${w.label} ${w.blockWeek} · ${shortDate(w.start)}${w.tss != null ? ` · ${w.tss} TSS` : ''}`}
                    style={{
                      backgroundColor: PHASE_COLORS[w.phase],
                      opacity: w.easeOff ? 0.55 : 1,
                      outline: current ? '2px solid var(--color-navy)' : 'none', outlineOffset: 1,
                    }} />
                )
              })}
            </div>
            {b.weeks >= 3 && (
              <p className="text-[9px] mt-0.5 truncate" style={muted}>{b.label}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
