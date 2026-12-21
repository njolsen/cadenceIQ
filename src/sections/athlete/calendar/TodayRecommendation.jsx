import { toIsoDate } from '../../../lib/dates'
import { scoreColor, scoreDay, internalHealth } from '../overview/readiness'
import { todayOptions, coachCall, ROLE_LABEL } from '../overview/todayOptions'
import { readinessContext } from '../overview/readinessContext'
import { minutesText } from '../overview/todayPlan'
import { ZONE_LEGEND } from './workout-builder/workoutMath'
import { tint } from '../../../lib/colors'
import { nextRace } from '../../../lib/races'
import { garminLabel, fromGarmin } from '../../../lib/garmin'
import { choiceLimit } from '../overview/planAdjust'

const KIND_COLOR = { rest: 'var(--color-faint)', easy: 'var(--zone-1)', endurance: 'var(--zone-2)', hard: 'var(--zone-4)', long: 'var(--zone-2)' }
const ZONE_COLOR = Object.fromEntries(ZONE_LEGEND.map(([color, name]) => [name, color]))

// Yesterday's training → today's advice, at the top of the calendar. today: today's saved
// day (null until loaded); whoopLive: today's live Whoop values; seasonWeeks, trainingPlan and
// recoveryHistory: what readiness weighs beyond the day (CIQ-123, readinessContext());
// timeOff: today's calendarNotes() entry (CIQ-182): a day off, or the eased session.
export default function TodayRecommendation({ todayDate, today, whoopLive, activityByDate, userWorkouts, seasonData, seasonWeeks, trainingPlan, recoveryHistory, timeOff = null }) {
  const d = new Date(todayDate + 'T12:00:00')
  d.setDate(d.getDate() - 1)
  const yesterdayStr = toIsoDate(d)

  const stravaYest = activityByDate[yesterdayStr] ?? []
  const userYest   = userWorkouts[yesterdayStr] ?? []

  const stravaTSS  = stravaYest.reduce((s, a) => s + (a.est_tss || 0), 0)
  const stravaSecs = stravaYest.reduce((s, a) => s + (a.moving_time_s || 0), 0)
  const userBikeMins = userYest.filter(w => w.type === 'bike').reduce((s, w) => s + (w.totalMin || 0), 0)

  const yesterdayTSS   = Math.round(stravaTSS)
  const hadWorkout     = stravaSecs > 0 || userBikeMins > 0 || userYest.some(w => w.type !== 'event' && w.type !== 'plan' && w.type !== 'rest')

  let yesterdayLabel = 'Rest day'
  if (hadWorkout) {
    const mins = Math.round(stravaSecs / 60) || userBikeMins
    const h = Math.floor(mins / 60), m = mins % 60
    const durStr = h ? (m ? `${h}h ${m}m` : `${h}h`) : (m ? `${m}m` : '')
    const name = stravaYest[0]?.name || userYest.find(w => w.type !== 'event')?.name || 'Workout'
    const garmin = garminLabel(stravaYest.find(fromGarmin)) // Garmin's attribution (CIQ-114)
    yesterdayLabel = [name, garmin && `· ${garmin}`, durStr && `· ${durStr}`, yesterdayTSS && `· ${yesterdayTSS} TSS`].filter(Boolean).join(' ')
  }

  // Today: the choice picked on the Overview, or the coach's call, from the same scores and
  // choices as the Overview (readiness.js scoreDay, overview/todayOptions.js).
  const whoop = internalHealth(whoopLive)
  const rides = Object.values(activityByDate).flat()
  const context = readinessContext({ day: todayDate, rides, trainingPlan, seasonWeeks, races: seasonData?.races ?? [], recoveries: recoveryHistory })
  const { load } = context
  const scores = today ? scoreDay(today, whoop, false, context).scores : null
  let shown = null
  if (today?.choice) {
    shown = { name: today.choice.label, minutes: today.choice.minutes, zones: today.choice.zones ?? [], why: `Picked on the Overview (${ROLE_LABEL[today.choice.option] ?? today.choice.option}).`, kind: today.choice.kind }
  } else if (timeOff?.status === 'off') {
    shown = { name: 'Time off: no training', minutes: 0, zones: [], why: 'Your plan is cleared for time off (see the Overview).', kind: 'rest' }
  } else if (scores) {
    const bike = (userWorkouts[todayDate] ?? []).find(w => w.type === 'bike')
      ?? (userWorkouts[todayDate] ?? []).find(w => w.type === 'rest') ?? null // no pick, so no picked workout to skip; a plan's Rest day counts
    const result = todayOptions({
      scores, load,
      planned: bike && (timeOff?.eased[bike.id] ?? bike),
      race: nextRace(seasonData?.races, todayDate),
      limit: choiceLimit(timeOff?.status),
    })
    shown = coachCall(result)
  }
  const dot = shown ? KIND_COLOR[shown.kind] ?? 'var(--zone-2)' : 'var(--color-faint)'

  // The ring: today's readiness (always scored since CIQ-122), else the morning's recovery.
  const ringValue = scores?.readiness ?? whoop.recovery
  const score  = ringValue != null ? scoreColor(ringValue) : null
  const rColor = score?.text ?? 'var(--color-text-muted)'
  const rBg    = score?.bg ?? 'rgb(var(--rgb-ink) / 0.06)'
  const ringTitle = scores?.readiness != null ? `Readiness ${scores.readiness}` : whoop.recovery != null ? `Whoop recovery ${whoop.recovery}` : 'No readiness or Whoop recovery yet'

  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1.5 w-full min-w-0">

      {/* Yesterday (its own line on a phone) */}
      <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-auto sm:shrink-0">
        <span className="text-[11px] font-medium"
          style={{ color: 'rgb(var(--rgb-ink) / 0.28)' }}>Yesterday</span>
        <span className="text-xs font-medium truncate" style={{ color: 'var(--color-text)' }}>{yesterdayLabel}</span>
      </div>

      {/* Thin vertical rule */}
      <div className="hidden sm:block shrink-0 w-px h-3.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.13)' }} />

      {/* Today */}
      <div className="flex items-center gap-2.5 flex-1 min-w-0" title={shown?.why}>
        <span className="text-[11px] font-medium shrink-0"
          style={{ color: 'rgb(var(--rgb-ink) / 0.28)' }}>Today</span>
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dot }} />
        <span className="text-sm font-semibold truncate sm:shrink-0" style={{ color: 'var(--color-text)' }}>{shown?.name ?? '—'}</span>
        {shown?.minutes > 0 && (
          <span className="data-value text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{minutesText(shown.minutes)}</span>
        )}
        {shown?.zones.map(z => (
          <span key={z} className="data-value text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 hidden sm:inline"
            style={{ backgroundColor: tint(ZONE_COLOR[z], 20), color: 'var(--color-text)' }}>{z}</span>
        ))}
      </div>

      {/* Readiness ring — no label, the circle is self-evident */}
      <span className="data-value text-[11px] font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0"
        title={ringTitle}
        style={{ backgroundColor: rBg, color: rColor }}>{ringValue ?? '—'}</span>

    </div>
  )
}
