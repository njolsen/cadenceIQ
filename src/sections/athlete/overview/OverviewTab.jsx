import { useState, useMemo, useCallback } from 'react'
import { useLoad } from '../../../hooks/useLoad'
import { useAuth } from '../../../context/AuthContext'
import { useProfile } from '../../../context/ProfileContext'
import { loadDay, loadDays } from '../../../services/scheduleApi'
import MorningCheckIn from './MorningCheckIn'
import { morningScores, morningScore } from './morningCheckIn'
import { loadRecoveryDay } from '../../../services/recoveryApi'
import { toIsoDate } from '../../../lib/dates'
import DayOverview from './DayOverview'
import WeekStrip from './WeekStrip'
import GarageReminders from './GarageReminders'
import RidesStatus from '../../../components/RidesStatus'
import GarminNotice from '../../../components/GarminNotice'
import DayNav from './DayNav'
import useRecap from './useRecap'
import { readinessContext } from './readinessContext'
import { weekStrip } from './weekStrip'
import { recoveryBaseline } from './adviceWhy'
import WeekOverview from './WeekOverview'
import StageWeek from './StageWeek'
import { stageWeek, stageDetails } from './stageWeek'
import { weekRings } from './recoveryRing'
import { overviewHeader, fitnessSummary, weekSummary, bodySummary, todayBar } from './weekOverview'
import { internalHealth } from './readiness'
import { dayChoices, pickOption, undoPickOption } from './dayChoices'
import { fatigueCall, todaySwap } from './todayCall'
import { TODAY_DETAIL_ID } from './TodayBar'

const shiftDate = (iso, days) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

// Today is editable; earlier days are shown as they were saved and can't be changed.
export default function OverviewTab({ homeTick = 0, todayDate, today, todayStatus, onRetryToday, onSaveToday, calendarSync, booked, workouts, activityByDate, races, forecasts, trainingPlan, seasonWeeks, recoveryHistory, onOpenCalendar, onBuildPlan, onUploadPlan, onOpenAnalytics, onAddWorkout, onRemoveWorkout, timeOff = null, ridesStatus, onRetryRides, whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [viewDate, setViewDate] = useState(todayDate)
  // At midnight (CIQ-134) a rider looking at today moves on to the new today; one looking at
  // an earlier day stays there.
  const [shownToday, setShownToday] = useState(todayDate)
  if (shownToday !== todayDate) {
    setShownToday(todayDate)
    if (viewDate === shownToday) setViewDate(todayDate)
  }
  // The nav logo (CIQ-187) brings an earlier day back to today.
  const [seenHome, setSeenHome] = useState(homeTick)
  if (seenHome !== homeTick) {
    setSeenHome(homeTick)
    setViewDate(todayDate)
  }
  const isToday = viewDate === todayDate
  // The past day being viewed. Saved Whoop recovery is optional: without it the day shows external load only.
  const pastLoad = useLoad(isToday ? null : `${userId}|${viewDate}`, () =>
    Promise.all([loadDay(userId, viewDate), loadRecoveryDay(userId, viewDate).catch(() => null)])
      .then(([day, recovery]) => ({ day, recovery: recovery && { ...recovery, recoveryDate: recovery.date } })))
  const past = { status: pastLoad.status, day: null, recovery: null, ...pastLoad.value }

  // The last week's check-ins (CIQ-239): the body card reads them when there's no wearable.
  const weekDays = useLoad(`${userId}|${todayDate}|week`, () => loadDays(userId, shiftDate(todayDate, -6), shiftDate(todayDate, -1)), { keep: true })
  const checkIns = useMemo(() => [...(weekDays.value ?? []), ...(today ? [today] : [])], [weekDays.value, today])
  // The three-tap morning check-in (CIQ-240): from the body card or today's ring, saved on today.
  const [morningOpen, setMorningOpen] = useState(false)
  const canCheckIn = !!today && todayStatus === 'ready'
  const closeMorning = useCallback(() => setMorningOpen(false), [])

  // Today's HRV / resting HR / sleep against the rider's last 7 saved days (CIQ-21).
  // Optional: without it the reasons fall back to Whoop's own trend.
  const baseline = useMemo(() => (recoveryHistory ? recoveryBaseline(recoveryHistory, todayDate) : null), [recoveryHistory, todayDate])

  const status = isToday ? todayStatus : past.status
  const day = isToday ? today : past.day
  const retry = isToday ? onRetryToday : pastLoad.reload
  // The day's non-training commitments (travel, vacation…) from the calendar.
  const planEvents = (workouts[viewDate] ?? []).filter(w => w.type === 'plan')

  const rides = useMemo(() => Object.values(activityByDate).flat(), [activityByDate])
  const ftp = useProfile().profile?.ftp ?? null
  // What readiness weighs beyond the day itself (CIQ-123): the training load going into the
  // day shown (also today's options), where the plan is, and the rider's usual recovery.
  const context = useMemo(() => readinessContext({ day: viewDate, rides, trainingPlan, seasonWeeks, races, recoveries: recoveryHistory }),
    [viewDate, rides, trainingPlan, seasonWeeks, races, recoveryHistory])
  // The week around the day shown (CIQ-84): the strip, and for today the choices' week line.
  const choice = day?.choice ?? null
  const strip = useMemo(() => weekStrip({ workouts, rides, races, day: viewDate, choice, seasonWeeks, trainingPlan }), [workouts, rides, races, viewDate, choice, seasonWeeks, trainingPlan])
  // Today's live Whoop values fill in until the day is saved; early in the morning Whoop may
  // still be showing yesterday's recovery, which isn't today's.
  const liveRecovery = isToday && whoopLive && (!whoopLive.recoveryDate || whoopLive.recoveryDate === todayDate) ? whoopLive : null

  // Yesterday, relative to the day shown: the story header and the coach's take.
  const recapState = useRecap({ userId, day: viewDate, rides, liveRecovery })
  // Overview v3 (CIQ-234): today opens on the week at a glance; the day's detail follows.
  const seasonWeek = useMemo(() => (seasonWeeks ?? []).find(w => w.start <= todayDate && todayDate <= w.end) ?? null, [seasonWeeks, todayDate])
  // The today bar (CIQ-241): the plan stands unless fatigue is off the rider's normal; its swap
  // is today's Easier or Push yourself (dayChoices(), the same as the choices below).
  const todayRides = activityByDate[todayDate]
  const connected = ridesStatus === 'loading' || ridesStatus === 'error' || rides.length > 0 || Boolean(whoopStatus?.connected || whoopLive)
  const choices = useMemo(() => (isToday && today && todayStatus === 'ready'
    ? dayChoices({ day: today, whoop: internalHealth(whoopLive), context, dayItems: workouts[todayDate] ?? [], races, forecasts, week: strip, timeOff })
    : null), [isToday, today, todayStatus, whoopLive, context, workouts, todayDate, races, forecasts, strip, timeOff])
  const swap = choices ? todaySwap({ call: fatigueCall({ scores: choices.scores, day: today }), result: choices.options, choice }) : null
  const [barBusy, setBarBusy] = useState(false)
  async function barPick(run) {
    if (!today) return
    const save = patch => onSaveToday({ wake: internalHealth(whoopLive).wakeTime ?? today.wake, ...patch })
    const args = { day: today, dayItems: workouts[todayDate] ?? [], save, onAddWorkout, onRemoveWorkout }
    setBarBusy(true)
    try { await run(args) } finally { setBarBusy(false) }
  }
  const todayActions = {
    swap, busy: barBusy,
    onPick: option => barPick(args => pickOption({ ...args, option })),
    onKeep: () => choices?.options && barPick(args => pickOption({ ...args, option: choices.options.options[1] })),
    onUndo: () => barPick(undoPickOption),
  }

  const glance = useMemo(() => (isToday ? {
    header: overviewHeader({ day: todayDate, seasonWeeks, races }),
    fitness: fitnessSummary({ rides, day: todayDate, seasonWeek, hasPlan: Boolean(trainingPlan) }),
    week: weekSummary({ strip, seasonWeeks, rides, workouts }),
    body: bodySummary({ recoveries: recoveryHistory, today: liveRecovery, day: todayDate, checkIns }),
    today: todayBar({ items: workouts[todayDate] ?? [], choice, rides: todayRides ?? [], hasPlan: Boolean(trainingPlan), connected }),
    stage: stageWeek({ strip, workouts, rides, day: todayDate, ftp }),
    rings: weekRings({ dates: strip.days.map(d => d.date), recoveries: recoveryHistory ?? {}, today: todayDate, live: liveRecovery, checkIns: morningScores(checkIns) }),
    checkedIn: morningScore(today?.morning) != null,
  } : null), [isToday, todayDate, seasonWeeks, races, rides, strip, seasonWeek, workouts, recoveryHistory, liveRecovery, choice, ftp, checkIns, today, todayRides, trainingPlan, connected])

  const nav = {
    date: viewDate, isToday,
    onPrev: () => setViewDate(d => shiftDate(d, -1)),
    onNext: () => setViewDate(d => shiftDate(d, 1)),
    onToday: () => setViewDate(todayDate),
  }

  return (
    <div className="space-y-4">
      {glance && (
        <WeekOverview {...glance} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onUploadPlan={onUploadPlan} onCheckIn={canCheckIn ? () => setMorningOpen(true) : null} todayActions={todayActions}>
          <StageWeek stage={glance.stage} rings={glance.rings} details={stageDetails(glance.stage, strip)} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onCheckIn={canCheckIn ? () => setMorningOpen(true) : null} />
        </WeekOverview>
      )}
      {morningOpen && canCheckIn && <MorningCheckIn day={today} save={onSaveToday} onClose={closeMorning} />}
      {status === 'ready' && day ? (
        <div id={TODAY_DETAIL_ID} className="space-y-4 scroll-mt-4">
        <DayOverview
          key={viewDate}
          day={day}
          readOnly={!isToday}
          onSave={onSaveToday}
          recapState={recapState}
          nav={nav}
          calendarSync={isToday ? calendarSync : null}
          planEvents={planEvents}
          dayItems={workouts[viewDate] ?? []}
          dayRides={activityByDate[viewDate] ?? []}
          races={races}
          forecasts={isToday ? forecasts : null}
          context={context}
          week={isToday ? strip : null}
          baseline={isToday ? baseline : null}
          onAddWorkout={onAddWorkout}
          onRemoveWorkout={onRemoveWorkout}
          timeOff={timeOff}
          whoopStatus={whoopStatus}
          whoopLive={isToday ? whoopLive : past.recovery}
          whoopLoadFailed={whoopLoadFailed}
          onRetryWhoop={onRetryWhoop}
        >
          {!isToday && <WeekStrip strip={strip} booked={booked} onOpenCalendar={onOpenCalendar} />}
          {ridesStatus !== 'ready' && <RidesStatus status={ridesStatus} onRetry={onRetryRides} />}
          {isToday && <GarageReminders />}
          <GarminNotice rides={rides} className="px-1" />
          {/* The detail that used to live on the Overview (Recap, Internal Health, External Load) */}
          <p className="text-[12px] px-1" style={{ color: 'var(--color-text-muted)' }}>
            More detail:{' '}
            <button onClick={() => onOpenAnalytics('Journal')} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>days and weeks in the Journal</button>
            {' · '}
            <button onClick={() => onOpenAnalytics('Health')} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>HRV, resting HR and sleep in Health</button>
            {' · '}
            <button onClick={() => onOpenAnalytics('Load')} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>fitness and form in Load</button>
          </p>
        </DayOverview>
        </div>
      ) : (
        <>
          <DayNav {...nav} />
          <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
            {status === 'error' ? (
              <>Couldn't load this day's schedule.{' '}
                <button onClick={retry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
              </>
            ) : 'Loading your day…'}
          </div>
        </>
      )}
    </div>
  )
}
