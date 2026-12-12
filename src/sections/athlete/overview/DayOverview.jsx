import { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { scoreDay, readinessSnapshot, internalHealth } from './readiness'
import StoryHeader from './StoryHeader'
import TodayOptions from './TodayOptions'
import { plannedWorkout } from './todayPlan'
import { todayOptions } from './todayOptions'
import { coachTake } from './coachTake'
import { adviceFactors, adviceChanges } from './adviceWhy'
import { yesterdayStory, todayStory } from './story'
import { nextRace } from '../../../lib/races'
import { storyFacts, withAiStory } from './aiStory'
import { useAiStory } from './useAiStory'
import PlanMyDay from './PlanMyDay'

// One day on the Overview as a story: the story header (yesterday → so today → the call,
// CIQ-82, with the day line), today's choices and the coach's take (CIQ-83), then the cards
// passed as children (the week strip, CIQ-84); the inputs live in Plan my day. The day is the saved day (see
// services/scheduleApi.js) plus Whoop. Every change goes through onSave(patch); readOnly (a
// past day) shows the day as saved, with no editing.
// recapState: useRecap() for the day (yesterday's story); nav: DayNav props for the header.
// load: loadContext() for the day (fitness, fatigue, last 7 days); week: weekStrip() (today);
// baseline: recoveryBaseline() for today's reasons; onAddWorkout / onRemoveWorkout:
// the calendar's handlers, used by "Do this" (each resolves to the saved item / true, or
// undefined when the save failed and the page shows the error).
export default function DayOverview({ children, day, readOnly, onSave, recapState, nav, calendarSync = null, planEvents = [], dayItems = [], races = [], load = null, week = null, baseline = null, onAddWorkout, onRemoveWorkout, whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop }) {
  const [planOpen, setPlanOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const closePlan = useCallback(() => setPlanOpen(false), [])
  const whoop = internalHealth(whoopLive)
  // 'past' | 'disconnected' | 'loading' | 'error' | 'ready'
  // A past day shows the Whoop recovery saved for it (recovery_days), or 'past' when none was saved.
  const whoopState = readOnly ? (whoopLive ? 'ready' : 'past') : !whoopStatus?.connected ? 'disconnected' : whoopLive ? 'ready' : whoopLoadFailed ? 'error' : 'loading'

  // Wake comes from Whoop when available (read-only); otherwise the athlete sets it. Whoop's
  // wake is saved with the day so a past day's timeline can be redrawn without Whoop.
  // scoreDay → dayScores: the same math as the journal and the calendar's Today strip.
  const { wake, bed: effectiveBed, scores } = scoreDay(day, whoop, readOnly)
  const save = patch => onSave({ wake: whoop.wakeTime ?? day.wake, ...patch })

  // A logged today saves what it shows (score + advice) for the readiness journal (CIQ-19),
  // again whenever it changes (e.g. Whoop's recovery arrives after the day was logged).
  // Not while Whoop is still loading, so it doesn't save a score about to change.
  const snapshot = readOnly || whoopState === 'loading' ? null : readinessSnapshot(scores, whoop.recovery)
  const snapshotKey = JSON.stringify(snapshot)
  useEffect(() => {
    if (readOnly || !snapshot || snapshotKey === JSON.stringify(day.readiness ?? null)) return
    save({ readiness: snapshot })
  }, [snapshotKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Three options for today; past days only show what was advised and picked.
  // The planned bike workout: not the one an earlier pick added.
  const plannedItem = dayItems.find(i => i.type === 'bike' && i.id !== day.choice?.workoutId) ?? null
  const race = nextRace(races, day.date)
  const options = readOnly ? null : todayOptions({ scores, load, planned: plannedItem, race, week })

  // Why the advice is what it is, and what would change it (CIQ-21).
  const factors = adviceFactors({ scores, day, whoop, baseline })
  const why = readOnly ? null : { factors, changes: adviceChanges({ scores }) }

  // The story told at the top (CIQ-82): yesterday, then what it means for today.
  const planned = plannedItem ? { ...plannedWorkout(plannedItem), name: plannedItem.name || 'Planned workout' } : null
  const rulesStory = todayStory({ scores, options, choice: day.choice ?? null, planned, factors, race, logged: Boolean(day.loggedAt), saved: readOnly ? day.readiness : null })
  // The coach's take beside the choices (CIQ-83), from the same reasons and yesterday's ride.
  const rulesTake = options ? coachTake({ result: options, factors, yesterday: recapState.status === 'ready' ? recapState.recap.yesterday : null }) : null
  // While the coach is on (CIQ-71), Claude words 'So today' and the take from the facts above
  // (nothing from rides: those lines keep the rules wording), once per day, saved with it.
  const facts = storyFacts({ story: rulesStory, take: rulesTake, factors, planned, logged: Boolean(day.loggedAt), best: scores.windows?.[0] ?? null, race })
  const ai = useAiStory({ day, facts, ready: !readOnly && Boolean(day.loggedAt) && whoopState !== 'loading' })
  const { story, take: aiTake } = withAiStory(rulesStory, rulesTake, ai)
  const take = aiTake?.ai ? { ...aiTake, date: day.date } : aiTake // the day the thumbs rate (CIQ-73)
  const yesterday = { status: recapState.status, story: recapState.status === 'ready' ? yesterdayStory(recapState.recap.yesterday, !readOnly) : null, onRetry: recapState.retry }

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

  return (
    <>
      <StoryHeader
        day={day} scores={scores} whoopState={whoopState} readOnly={readOnly} wake={wake} effectiveBed={effectiveBed}
        yesterday={yesterday} today={story} why={why} nav={nav}
        onConnectWhoop={onConnectWhoop} onRetryWhoop={onRetryWhoop} onOpenPlan={() => setPlanOpen(true)}
      />
      <TodayOptions result={options} take={take} saved={day.readiness} choice={day.choice ?? null} readOnly={readOnly} logged={Boolean(day.loggedAt)}
        busy={picking} onPick={pick} onUndo={undoPick} />
      {children}
      {/* Rendered on <body> so the page's spacing and stacking don't apply to the overlay */}
      {planOpen && createPortal(
        <PlanMyDay
          day={day} scores={scores} whoop={whoop} wake={wake} effectiveBed={effectiveBed}
          readOnly={readOnly} planEvents={planEvents} calendarSync={calendarSync} save={save} onClose={closePlan}
        />,
        document.body,
      )}
    </>
  )
}
