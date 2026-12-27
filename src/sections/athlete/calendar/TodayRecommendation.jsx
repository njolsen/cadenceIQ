import { toIsoDate } from '../../../lib/dates'
import { scoreDay, internalHealth } from '../overview/readiness'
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
  const hasRides = rides.length > 0
  const planned = (userWorkouts[todayDate] ?? []).find(w => w.type === 'bike')
    ?? (userWorkouts[todayDate] ?? []).find(w => w.type === 'rest') ?? null // no pick, so no picked workout to skip; a plan's Rest day counts
  const scores = today ? scoreDay(today, whoop, false, context).scores : null
  let shown = null
  if (today?.choice) {
    shown = { name: today.choice.label, minutes: today.choice.minutes, zones: today.choice.zones ?? [], why: `Picked on the Overview (${ROLE_LABEL[today.choice.option] ?? today.choice.option}).`, kind: today.choice.kind }
  } else if (timeOff?.status === 'off') {
    shown = { name: 'Time off: no training', minutes: 0, zones: [], why: 'Your plan is cleared for time off (see the Overview).', kind: 'rest' }
  } else if (scores && (hasRides || planned)) { // nothing ridden and nothing planned: no made-up recommendation
    const bike = planned
    const result = todayOptions({
      scores, load,
      planned: bike && (timeOff?.eased[bike.id] ?? bike),
      race: nextRace(seasonData?.races, todayDate),
      limit: choiceLimit(timeOff?.status),
    })
    shown = coachCall(result)
  }
  const dot = shown ? KIND_COLOR[shown.kind] ?? 'var(--zone-2)' : 'var(--color-faint)'

  // Nothing ridden and nothing planned: the strip would only guess, so it isn't drawn (CIQ-290).
  const showYesterday = hasRides || hadWorkout
  if (!showYesterday && !shown) return null

  return (
    <div data-testid="calendar-today" className="px-4 py-2 flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1.5 w-full min-w-0" style={{ borderBottom: 'var(--border)' }}>

      {/* Yesterday (its own line on a phone) */}
      {showYesterday && (
        <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-auto sm:shrink-0">
          <span className="text-[11px] font-medium" style={{ color: 'var(--color-text-muted)' }}>Yesterday</span>
          <span className="text-xs font-medium truncate" style={{ color: 'var(--color-text)' }}>{yesterdayLabel}</span>
        </div>
      )}

      {showYesterday && shown && <div className="hidden sm:block shrink-0 w-px h-3.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.13)' }} />}

      {/* Today */}
      {shown && <div className="flex items-center gap-2.5 flex-1 min-w-0" title={shown.why}>
        <span className="text-[11px] font-medium shrink-0" style={{ color: 'var(--color-text-muted)' }}>Today</span>
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: dot }} />
        <span className="text-sm font-semibold truncate sm:shrink-0" style={{ color: 'var(--color-text)' }}>{shown.name}</span>
        {shown.minutes > 0 && (
          <span className="data-value text-xs shrink-0" style={{ color: 'var(--color-text-muted)' }}>{minutesText(shown.minutes)}</span>
        )}
        {shown.zones.map(z => (
          <span key={z} className="data-value text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 hidden sm:inline"
            style={{ backgroundColor: tint(ZONE_COLOR[z], 20), color: 'var(--color-text)' }}>{z}</span>
        ))}
      </div>}
    </div>
  )
}
