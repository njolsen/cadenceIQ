import { useState, useMemo, useCallback, useEffect } from 'react'
import { useLoad } from '../../../hooks/useLoad'
import { useAuth } from '../../../context/AuthContext'
import { useProfile } from '../../../context/ProfileContext'
import { loadDays } from '../../../services/scheduleApi'
import MorningCheckIn from './MorningCheckIn.jsx'
import { morningScores, morningScore } from './morningCheckIn.js'
import { toIsoDate } from '../../../lib/dates'
import GarageReminders from './GarageReminders'
import RidesStatus from '../../../components/RidesStatus'
import GarminNotice from '../../../components/GarminNotice'
import WahooNotice from '../../../components/WahooNotice'
import FtpTestResult from '../../../components/FtpTestResult'
import { isFtpTest } from '../../../lib/ftpTest'
import { readinessContext } from './readinessContext'
import { weekStrip } from './weekStrip'
import WeekOverview from './WeekOverview.jsx'
import StageWeek from './StageWeek.jsx'
import TimeOffPlan from './TimeOffPlan'
import TodayCheckIn from './TodayCheckIn'
import { stageWeek, stageDetails } from './stageWeek.js'
import { weekRings } from './recoveryRing'
import { overviewHeader, fitnessSummary, weekSummary, bodySummary, todayBar } from './weekOverview.js'
import { internalHealth, readinessSnapshot } from './readiness'
import { dayChoices, pickOption, undoPickOption } from './dayChoices'
import { fatigueCall, todaySwap } from './todayCall'
import { APP_LAYOUT } from '../../../lib/native'

const shiftDate = (iso, days) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

// The Overview (CIQ-234): today only. The week at a glance (WeekOverview: the three cards, the
// stage, then the navy Today section: the today bar and how the rider is today, TodayCheckIn),
// then the time off plan, an FTP test's result and notices. The old day view (story header, timeline, today's three choices,
// earlier days) was removed: the journal keeps the days, and today's readiness is still worked
// out and saved for it here.
export default function OverviewTab({ todayDate, today, todayStatus, onRetryToday, onSaveToday, calendarSync, workouts, activityByDate, races, forecasts, trainingPlan, seasonWeeks, recoveryHistory, onOpenCalendar, onBuildPlan, onUploadPlan, onOpenAnalytics, onAddWorkout, onRemoveWorkout, timeOff = null, ridesStatus, onRetryRides, whoopStatus, whoopLive, whoopLoadFailed }) {
  const { user } = useAuth()
  const userId = user?.id ?? null

  // The last week's check-ins (CIQ-239): the body card reads them when there's no wearable.
  const weekDays = useLoad(`${userId}|${todayDate}|week`, () => loadDays(userId, shiftDate(todayDate, -6), shiftDate(todayDate, -1)), { keep: true })
  const checkIns = useMemo(() => [...(weekDays.value ?? []), ...(today ? [today] : [])], [weekDays.value, today])
  // The three-tap morning check-in (CIQ-240): from the body card or today's ring, saved on today.
  const [morningOpen, setMorningOpen] = useState(false)
  const ready = !!today && todayStatus === 'ready'
  const closeMorning = useCallback(() => setMorningOpen(false), [])

  const rides = useMemo(() => Object.values(activityByDate).flat(), [activityByDate])
  const ftp = useProfile().profile?.ftp ?? null
  const dayItems = useMemo(() => workouts[todayDate] ?? [], [workouts, todayDate])
  // What readiness weighs beyond the day itself (CIQ-123): the training load going into today,
  // where the plan is, and the rider's usual recovery.
  const context = useMemo(() => readinessContext({ day: todayDate, rides, trainingPlan, seasonWeeks, races, recoveries: recoveryHistory }),
    [todayDate, rides, trainingPlan, seasonWeeks, races, recoveryHistory])
  const choice = today?.choice ?? null
  const strip = useMemo(() => weekStrip({ workouts, rides, races, day: todayDate, choice, seasonWeeks, trainingPlan }), [workouts, rides, races, todayDate, choice, seasonWeeks, trainingPlan])
  // Today's live wearable values; early in the morning Whoop may still show yesterday's recovery.
  const liveRecovery = whoopLive && (!whoopLive.recoveryDate || whoopLive.recoveryDate === todayDate) ? whoopLive : null
  const whoop = internalHealth(liveRecovery)
  const seasonWeek = useMemo(() => (seasonWeeks ?? []).find(w => w.start <= todayDate && todayDate <= w.end) ?? null, [seasonWeeks, todayDate])
  const todayRides = activityByDate[todayDate]
  const connected = ridesStatus === 'loading' || ridesStatus === 'error' || rides.length > 0 || Boolean(whoopStatus?.connected || whoopLive)
  // Today's scores and options (dayChoices()): the today bar's swap (CIQ-241), the check-in's
  // schedule and the journal's snapshot.
  const choices = useMemo(() => (ready
    ? dayChoices({ day: today, whoop: internalHealth(whoopLive), context, dayItems, races, forecasts, week: strip, timeOff })
    : null), [ready, today, whoopLive, context, dayItems, races, forecasts, strip, timeOff])
  const swap = choices ? todaySwap({ call: fatigueCall({ scores: choices.scores, day: today }), result: choices.options, choice }) : null
  const save = useCallback(patch => onSaveToday({ wake: internalHealth(whoopLive).wakeTime ?? today?.wake, ...patch }), [onSaveToday, whoopLive, today])

  // Today's readiness, saved for the journal (CIQ-19) whenever it changes, but not while the
  // wearable or the rides are still loading, so it doesn't save a score about to change.
  const wearableSettled = (!whoopStatus?.connected && !whoopLive) || Boolean(whoopLive) || whoopLoadFailed
  const snapshot = choices && wearableSettled && ridesStatus !== 'loading' ? readinessSnapshot(choices.scores, whoop.recovery) : null
  const snapshotKey = JSON.stringify(snapshot)
  useEffect(() => {
    if (!snapshot || snapshotKey === JSON.stringify(today?.readiness ?? null)) return
    save({ readiness: snapshot })
  }, [snapshotKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const [barBusy, setBarBusy] = useState(false)
  async function barPick(run) {
    if (!today) return
    setBarBusy(true)
    try { await run({ day: today, dayItems, save, onAddWorkout, onRemoveWorkout }) } finally { setBarBusy(false) }
  }
  const todayActions = {
    swap, busy: barBusy,
    onPick: option => barPick(args => pickOption({ ...args, option })),
    onKeep: () => choices?.options && barPick(args => pickOption({ ...args, option: choices.options.options[1] })),
    onUndo: () => barPick(undoPickOption),
  }

  const glance = useMemo(() => ({
    header: overviewHeader({ day: todayDate, seasonWeeks, races }),
    fitness: fitnessSummary({ rides, day: todayDate, seasonWeek, hasPlan: Boolean(trainingPlan) }),
    week: weekSummary({ strip, seasonWeeks, rides, workouts }),
    body: bodySummary({ recoveries: recoveryHistory, today: liveRecovery, day: todayDate, checkIns }),
    today: todayBar({ items: dayItems, choice, rides: todayRides ?? [], hasPlan: Boolean(trainingPlan), connected }),
    stage: stageWeek({ strip, workouts, rides, day: todayDate, ftp }),
    rings: weekRings({ dates: strip.days.map(d => d.date), recoveries: recoveryHistory ?? {}, today: todayDate, live: liveRecovery, checkIns: morningScores(checkIns) }),
    checkedIn: morningScore(today?.morning) != null,
  }), [todayDate, seasonWeeks, races, rides, strip, seasonWeek, workouts, recoveryHistory, liveRecovery, choice, ftp, checkIns, today, todayRides, trainingPlan, connected, dayItems])

  // Nothing to show yet (CIQ-283): no rides, no plan, no wearable and check-ins. One setup panel
  // replaces the cards, the stage and the today bar, each of which would ask for the same steps.
  const firstRun = ridesStatus !== 'loading' && glance.fitness.rideDays === 0 && glance.week.state === 'none' && glance.body.state === 'none'

  // An FTP test today (CIQ-138): Enter your result.
  const ftpTest = dayItems.find(i => i.type === 'bike' && isFtpTest(i.name)) ?? null
  // A tap before today has loaded still opens the check-in, once it has.
  const checkIn = () => setMorningOpen(true)
  const link = { color: 'var(--color-blue-text)' }
  // How are you today?, in the Today section under the today bar.
  const todayCheckIn = ready && choices ? (
    <TodayCheckIn day={today} choices={choices} whoop={whoop} save={save} calendarSync={calendarSync} planEvents={dayItems.filter(w => w.type === 'plan')} />
  ) : (
    <p className="px-4 sm:px-6 py-4 text-sm" style={{ color: 'rgb(var(--rgb-white) / 0.7)' }}>
      {todayStatus === 'error' ? (
        <>Couldn&apos;t load today&apos;s check-in.{' '}<button onClick={onRetryToday} className="font-semibold underline" style={{ color: 'var(--color-white)' }}>Retry</button></>
      ) : 'Loading your day…'}
    </p>
  )

  return (
    // On a phone the pinned today bar covers the page's end, so the room for it goes there, after the
    // notices, not between the sections (CIQ-285); the first-run panel has no bar.
    <div className={`space-y-4 ${firstRun || APP_LAYOUT ? '' : swap ? 'pb-52 sm:pb-0' : 'pb-24 sm:pb-0'}`}>
      <WeekOverview {...glance} firstRun={firstRun} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onUploadPlan={onUploadPlan} onCheckIn={checkIn} todayActions={todayActions} checkIn={todayCheckIn}>
        {app => <StageWeek stage={glance.stage} rings={glance.rings} details={stageDetails(glance.stage, strip)} onOpenCalendar={onOpenCalendar} onBuildPlan={onBuildPlan} onCheckIn={checkIn} {...app} />}
      </WeekOverview>
      {morningOpen && ready && <MorningCheckIn day={today} save={onSaveToday} onClose={closeMorning} />}
      <TimeOffPlan timeOff={timeOff} today={todayDate} />
      {ftpTest && <FtpTestResult title={ftpTest.name} rides={todayRides ?? []} />}
      {ridesStatus !== 'ready' && <RidesStatus status={ridesStatus} onRetry={onRetryRides} />}
      <GarageReminders />
      <GarminNotice rides={rides} className="px-1" />
      <WahooNotice rides={rides} className="px-1" />
      <p className="text-[12px] px-1" style={{ color: 'var(--color-text-muted)' }}>
        More detail:{' '}
        <button onClick={() => onOpenAnalytics('Journal')} className="font-semibold" style={link}>days and weeks in the Journal</button>
        {' · '}
        <button onClick={() => onOpenAnalytics('Health')} className="font-semibold" style={link}>HRV, resting HR and sleep in Health</button>
        {' · '}
        <button onClick={() => onOpenAnalytics('Load')} className="font-semibold" style={link}>fitness and form in Load</button>
      </p>
    </div>
  )
}
