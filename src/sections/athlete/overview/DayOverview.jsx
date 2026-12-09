import { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { dayScores, readinessSnapshot, internalHealth } from './readiness'
import ReadinessHero from './ReadinessHero'
import TodayAdvice from './TodayAdvice'
import TodayPlanCard from './TodayPlanCard'
import { todayPlan } from './todayPlan'
import PlanMyDay from './PlanMyDay'

// One day on the Overview as a story: the readiness headline, the cards passed as children
// (recap…), the day's calendar plan, then what to ride; the inputs live in Plan my day. The day is the saved day (see
// services/scheduleApi.js) plus Whoop. Every change goes through onSave(patch); readOnly (a
// past day) shows the day as saved, with no editing.
export default function DayOverview({ children, day, readOnly, onSave, planEvents = [], dayItems = [], races = [], onOpenCalendar, whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop, onDisconnectWhoop }) {
  const [planOpen, setPlanOpen] = useState(false)
  const closePlan = useCallback(() => setPlanOpen(false), [])
  const whoop = internalHealth(whoopLive)
  // 'past' | 'disconnected' | 'loading' | 'error' | 'ready'
  // A past day shows the Whoop recovery saved for it (recovery_days), or 'past' when none was saved.
  const whoopState = readOnly ? (whoopLive ? 'ready' : 'past') : !whoopStatus?.connected ? 'disconnected' : whoopLive ? 'ready' : whoopLoadFailed ? 'error' : 'loading'

  // Wake comes from Whoop when available (read-only); otherwise the athlete sets it. Whoop's
  // wake is saved with the day so a past day's timeline can be redrawn without Whoop.
  // A past day keeps the wake saved with it (local clock time); saved Whoop wake fills a gap.
  const wake = (readOnly ? day.wake : null) ?? whoop.wakeTime ?? day.wake ?? '06:00' // 06:00 only for timeline math until set
  const effectiveBed = day.bed ?? '22:00' // fallback for timeline calculations until user sets bedtime
  const save = patch => onSave({ wake: whoop.wakeTime ?? day.wake, ...patch })

  // readiness.js dayScores: the same math the journal uses
  const scores = dayScores({ wake, bed: effectiveBed, blocks: day.blocks, stress: day.stress, injury: day.injury, recovery: whoop.recovery, loggedAt: day.loggedAt })

  // A logged today saves what it shows (score + advice) for the readiness journal (CIQ-19),
  // again whenever it changes (e.g. Whoop's recovery arrives after the day was logged).
  // Not while Whoop is still loading, so it doesn't save a score about to change.
  const snapshot = readOnly || whoopState === 'loading' ? null : readinessSnapshot(scores, whoop.recovery)
  const snapshotKey = JSON.stringify(snapshot)
  useEffect(() => {
    if (readOnly || !snapshot || snapshotKey === JSON.stringify(day.readiness ?? null)) return
    save({ readiness: snapshot })
  }, [snapshotKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Today's calendar items, checked against the free time and (once logged) readiness.
  const plan = todayPlan({ items: dayItems, races, day: day.date, check: readOnly ? null : { windows: scores.windows, readiness: scores.readiness, rec: scores.rec } })

  return (
    <>
      <ReadinessHero
        day={day} scores={scores} whoop={whoop} whoopState={whoopState} whoopStatus={whoopStatus}
        readOnly={readOnly} wake={wake} effectiveBed={effectiveBed}
        onConnectWhoop={onConnectWhoop} onDisconnectWhoop={onDisconnectWhoop} onRetryWhoop={onRetryWhoop}
        onOpenPlan={() => setPlanOpen(true)}
      />
      {children}
      <TodayPlanCard plan={plan} readOnly={readOnly} logged={Boolean(day.loggedAt)} onOpenCalendar={onOpenCalendar} />
      <TodayAdvice rec={scores.rec} saved={day.readiness} readOnly={readOnly} logged={Boolean(day.loggedAt)} />
      {/* Rendered on <body> so the page's spacing and stacking don't apply to the overlay */}
      {planOpen && createPortal(
        <PlanMyDay
          day={day} scores={scores} whoop={whoop} wake={wake} effectiveBed={effectiveBed}
          readOnly={readOnly} planEvents={planEvents} save={save} onClose={closePlan}
        />,
        document.body,
      )}
    </>
  )
}
