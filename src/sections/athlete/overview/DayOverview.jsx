import { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { scoreDay, readinessSnapshot, internalHealth } from './readiness'
import StoryHeader from './StoryHeader'
import TodayOptions from './TodayOptions'
import DayTimeline from './DayTimeline'
import { plannedWorkout } from './todayPlan'
import { todayOptions } from './todayOptions'
import { coachTake } from './coachTake'
import { adviceFactors, adviceChanges } from './adviceWhy'
import { yesterdayStory, todayStory } from './story'
import { nextRace } from '../../../lib/races'
import { storyFacts, withAiStory } from './aiStory'
import { useAiStory } from './useAiStory'
import DaySchedule from './DaySchedule'
import FtpTestResult from '../../../components/FtpTestResult'
import { isFtpTest } from '../../../lib/ftpTest'
import TimeOffPlan from './TimeOffPlan'
import { choiceLimit } from './planAdjust'

// One day on the Overview as a story: the story header (the day, the ring and the call, CIQ-82,
// with how readiness is built and how the rider is, CIQ-122), then Today: the day's timeline
// (yesterday → this morning → the coach's call, CIQ-193) over today's choices (CIQ-83), then the cards passed as children (the week strip, CIQ-84); the
// schedule opens in DaySchedule. The day is the saved day (see
// services/scheduleApi.js) plus Whoop. Every change goes through onSave(patch); readOnly (a
// past day) shows the day as saved, with no editing.
// recapState: useRecap() for the day (yesterday's story); nav: DayNav props for the header.
// context: readinessContext() for the day ({ load, outlook, usual }: the past and future readiness
// weighs, CIQ-123; load also feeds today's options); week: weekStrip() (today);
// baseline: recoveryBaseline() for today's reasons; onAddWorkout / onRemoveWorkout:
// the calendar's handlers, used by "Do this" (each resolves to the saved item / true, or
// undefined when the save failed and the page shows the error).
// timeOff: useTimeOff() (CIQ-182): the plan around time off; dayItems are already adjusted.
export default function DayOverview({ children, day, readOnly, onSave, recapState, nav, calendarSync = null, planEvents = [], dayItems = [], dayRides = [], races = [], forecasts = null, context = null, week = null, baseline = null, onAddWorkout, onRemoveWorkout, timeOff = null, whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop }) {
  const [scheduleOpen, setScheduleOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const closeSchedule = useCallback(() => setScheduleOpen(false), [])
  const whoop = internalHealth(whoopLive)
  // 'past' | 'disconnected' | 'loading' | 'error' | 'ready'
  // A past day shows the Whoop recovery saved for it (recovery_days), or 'past' when none was saved.
  // No wearable is 'disconnected' on any day: nothing is missing, so nothing is said (CIQ-167).
  const whoopState = !whoopStatus?.connected && !whoopLive ? 'disconnected' : readOnly ? (whoopLive ? 'ready' : 'past') : whoopLive ? 'ready' : whoopLoadFailed ? 'error' : 'loading'

  // Wake comes from Whoop when available (read-only); otherwise the athlete sets it. Whoop's
  // wake is saved with the day so a past day's timeline can be redrawn without Whoop.
  // Past (training load), present (this morning) and future (the plan and the next race):
  // scoreDay → dayScores, the same math as the journal and the calendar's Today strip (CIQ-123).
  const recapReady = recapState.status === 'ready'
  const load = context?.load ?? null
  const { wake, bed: effectiveBed, scores } = scoreDay(day, whoop, readOnly, context ?? {})
  const save = patch => onSave({ wake: whoop.wakeTime ?? day.wake, ...patch })

  // Today saves what it shows (score + advice) for the readiness journal (CIQ-19), again
  // whenever it changes (Whoop's recovery arriving, a calendar sync, a reported item). Not
  // while Whoop or the rides are still loading, so it doesn't save a score about to change.
  const settled = !readOnly && whoopState !== 'loading' && recapReady
  const snapshot = settled ? readinessSnapshot(scores, whoop.recovery) : null
  const snapshotKey = JSON.stringify(snapshot)
  useEffect(() => {
    if (readOnly || !snapshot || snapshotKey === JSON.stringify(day.readiness ?? null)) return
    save({ readiness: snapshot })
  }, [snapshotKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Three options for today; past days only show what was advised and picked.
  // The planned bike workout: not the one an earlier pick added.
  const plannedItem = dayItems.find(i => i.type === 'bike' && i.id !== day.choice?.workoutId)
    ?? dayItems.find(i => i.type === 'rest') ?? null // a plan's Rest day: Plan says rest (CIQ-222)
  // Today's next race carries its projected race-day form (CIQ-142); a past day's doesn't.
  const next = nextRace(races, day.date)
  const race = next && !readOnly && forecasts?.[next.id] ? { ...next, forecast: forecasts[next.id] } : next
  // An FTP test today (CIQ-138): Enter your result under the choices.
  const ftpTest = readOnly ? null : dayItems.find(i => i.type === 'bike' && isFtpTest(i.name)) ?? null
  // Time off (CIQ-182): no choices on a day off; easing back caps them.
  const offStatus = timeOff?.plan.status[day.date] ?? null
  const options = readOnly || offStatus === 'off' ? null : todayOptions({ scores, load, planned: plannedItem, race, week, limit: choiceLimit(offStatus) })

  // Why the advice is what it is, and what would change it (CIQ-21).
  const factors = adviceFactors({ scores, whoop, baseline, scoreless: true }) // no score on the Overview (CIQ-234)
  const why = readOnly ? null : { factors, changes: adviceChanges({ scores, scoreless: true }) }

  // The story told at the top (CIQ-82): yesterday, then what it means for today.
  const planned = plannedItem?.type === 'bike' ? { ...plannedWorkout(plannedItem), name: plannedItem.name || 'Planned workout' } : null
  const rulesStory = todayStory({ scores, options, choice: day.choice ?? null, planned, factors, race, saved: readOnly ? day.readiness : null, off: !readOnly && offStatus === 'off' })
  // The coach's take beside the choices (CIQ-83), from the same reasons and yesterday's ride.
  const rulesTake = options ? coachTake({ result: options, factors, yesterday: recapState.status === 'ready' ? recapState.recap.yesterday : null }) : null
  // While the coach is on (CIQ-71), Claude words 'So today' and the take from the facts above
  // (nothing from rides: those lines keep the rules wording), once per day, saved with it.
  const facts = storyFacts({ story: rulesStory, take: rulesTake, factors, planned, best: scores.windows?.[0] ?? null, race })
  const ai = useAiStory({ day, facts, ready: settled && Boolean(day.readiness) })
  const { story, take: aiTake } = withAiStory(rulesStory, rulesTake, ai)
  const take = aiTake?.ai ? { ...aiTake, date: day.date } : aiTake // the day the thumbs rate (CIQ-73)
  const yesterday = { status: recapState.status, story: recapReady ? yesterdayStory(recapState.recap.yesterday, !readOnly) : null, onRetry: recapState.retry }

  // The workout an earlier pick added, while it's still on the calendar.
  const addedId = day.choice?.workoutId && dayItems.some(i => i.id === day.choice.workoutId) ? day.choice.workoutId : null

  // "Do this": swap the earlier pick's workout for this one (rest and planned options add
  // nothing), then save the pick with the day. A failed save stops here; the page shows why.
  async function pick(option) {
    setPicking(true)
    try {
      if (addedId && !(await onRemoveWorkout(day.date, addedId))) return
      let workoutId = null
      if (option.workout) {
        const added = await onAddWorkout(day.date, option.workout)
        if (!added) return
        workoutId = added.id
      }
      await save({ choice: { option: option.role, kind: option.kind, label: option.name, minutes: option.minutes, tss: option.tss, zones: option.zones, workoutId, at: new Date().toISOString() } })
    } finally {
      setPicking(false)
    }
  }
  async function undoPick() {
    setPicking(true)
    try {
      if (addedId && !(await onRemoveWorkout(day.date, addedId))) return
      await save({ choice: null })
    } finally {
      setPicking(false)
    }
  }

  // The day as one timeline (CIQ-193): yesterday → this morning → the coach's call → the choices.
  const timeline = (
    <DayTimeline date={day.date} readOnly={readOnly} yesterday={yesterday} today={story} take={take} choosing={Boolean(options)}
      pick={{ picked: day.choice?.option === 'coach', busy: picking, onPick: pick, onUndo: undoPick }} />
  )

  return (
    <>
      <StoryHeader
        day={day} scores={scores} whoopState={whoopState} readOnly={readOnly}
        headline={story.headline} why={why} nav={nav} save={save}
        onRetryWhoop={onRetryWhoop} onOpenSchedule={() => setScheduleOpen(true)}
      />
      {!readOnly && <TimeOffPlan timeOff={timeOff} today={day.date} />}
      {options || readOnly ? (
        <TodayOptions timeline={timeline} result={options} saved={day.readiness} choice={day.choice ?? null} readOnly={readOnly}
          busy={picking} onPick={pick} onUndo={undoPick} />
      ) : (
        <div className="card px-5 sm:px-7 pt-4"><p className="section-title mb-3">Today</p>{timeline}</div>
      )}
      {ftpTest && <FtpTestResult title={ftpTest.name} rides={dayRides} />}
      {children}
      {/* Rendered on <body> so the page's spacing and stacking don't apply to the overlay */}
      {scheduleOpen && createPortal(
        <DaySchedule
          day={day} scores={scores} whoop={whoop} wake={wake} effectiveBed={effectiveBed}
          readOnly={readOnly} planEvents={planEvents} calendarSync={calendarSync} save={save} onClose={closeSchedule}
        />,
        document.body,
      )}
    </>
  )
}
