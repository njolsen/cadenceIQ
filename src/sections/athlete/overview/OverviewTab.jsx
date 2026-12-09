import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { loadDay } from '../../../services/scheduleApi'
import { loadRecoveryDay, loadRecoveryDays } from '../../../services/recoveryApi'
import { toIsoDate } from '../../../lib/dates'
import DayOverview from './DayOverview'
import RecapCard from './RecapCard'
import { loadContext } from './todayOptions'
import { recoveryBaseline } from './adviceWhy'
import { addDays } from '../../../lib/pmc'

const shiftDate = (iso, days) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

// Today is editable; earlier days are shown as they were saved and can't be changed.
export default function OverviewTab({ todayDate, today, todayStatus, onRetryToday, onSaveToday, calendarSync, workouts, activityByDate, races, onOpenCalendar, onAddWorkout, onRemoveWorkout, ridesStatus, onRetryRides, whoopStatus, whoopLive, whoopLoadFailed, onRetryWhoop, onConnectWhoop, onDisconnectWhoop }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [viewDate, setViewDate] = useState(todayDate)
  const [past, setPast] = useState({ status: 'idle', day: null, recovery: null }) // the past day being viewed
  const [pastReload, setPastReload] = useState(0)
  const isToday = viewDate === todayDate

  useEffect(() => {
    if (isToday) return
    let current = true
    setPast({ status: 'loading', day: null, recovery: null })
    // Saved Whoop recovery is optional: without it the day shows external load only.
    Promise.all([loadDay(userId, viewDate), loadRecoveryDay(userId, viewDate).catch(() => null)])
      .then(([day, recovery]) => {
        if (current) setPast({ status: 'ready', day, recovery: recovery && { ...recovery, recoveryDate: recovery.date } })
      })
      .catch(() => { if (current) setPast({ status: 'error', day: null, recovery: null }) })
    return () => { current = false }
  }, [userId, viewDate, isToday, pastReload])

  // The week's saved Whoop days, so today's HRV / resting HR / sleep can be read against the
  // rider's usual (CIQ-21). Optional: without it the reasons fall back to Whoop's own trend.
  const [baseline, setBaseline] = useState(null)
  useEffect(() => {
    let current = true
    loadRecoveryDays(userId, addDays(todayDate, -7), addDays(todayDate, -1))
      .then(days => { if (current) setBaseline(recoveryBaseline(days, todayDate)) })
      .catch(() => {})
    return () => { current = false }
  }, [userId, todayDate])

  const status = isToday ? todayStatus : past.status
  const day = isToday ? today : past.day
  const retry = isToday ? onRetryToday : () => setPastReload(n => n + 1)
  // The day's non-training commitments (travel, vacation…) from the calendar.
  const planEvents = (workouts[viewDate] ?? []).filter(w => w.type === 'plan')

  const rides = useMemo(() => Object.values(activityByDate).flat(), [activityByDate])
  // Fitness / fatigue going into today and the last 7 days' load, for today's options.
  const load = useMemo(() => (isToday ? loadContext(rides, todayDate) : null), [isToday, rides, todayDate])
  // Today's live Whoop values fill in until the day is saved; early in the morning Whoop may
  // still be showing yesterday's recovery, which isn't today's.
  const liveRecovery = isToday && whoopLive && (!whoopLive.recoveryDate || whoopLive.recoveryDate === todayDate) ? whoopLive : null

  const dateObj = new Date(viewDate + 'T12:00:00')
  const navBtn = { color: 'var(--color-text-muted)', border: 'var(--border)', backgroundColor: 'var(--color-white)' }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button onClick={() => setViewDate(d => shiftDate(d, -1))} aria-label="Previous day"
          className="w-7 h-7 rounded-lg text-sm leading-none hover:opacity-80" style={navBtn}>‹</button>
        <p className="text-base font-bold" style={{ color: 'var(--color-navy)' }}>
          {dateObj.toLocaleDateString('en-US', { weekday: 'long' })}, {dateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
        </p>
        <button onClick={() => setViewDate(d => shiftDate(d, 1))} aria-label="Next day" disabled={isToday}
          className="w-7 h-7 rounded-lg text-sm leading-none hover:opacity-80 disabled:opacity-30" style={navBtn}>›</button>
        {!isToday && (
          <>
            <span className="text-[11px] px-2 py-0.5 rounded-full"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>Past day · view only</span>
            <button onClick={() => setViewDate(todayDate)} className="text-[11px] font-semibold"
              style={{ color: 'var(--color-blue-text)' }}>Back to today</button>
          </>
        )}
      </div>

      {status === 'ready' && day ? (
        <DayOverview
          key={viewDate}
          day={day}
          readOnly={!isToday}
          onSave={onSaveToday}
          calendarSync={isToday ? calendarSync : null}
          planEvents={planEvents}
          dayItems={workouts[viewDate] ?? []}
          races={races}
          load={load}
          baseline={isToday ? baseline : null}
          onOpenCalendar={onOpenCalendar}
          onAddWorkout={onAddWorkout}
          onRemoveWorkout={onRemoveWorkout}
          whoopStatus={whoopStatus}
          whoopLive={isToday ? whoopLive : past.recovery}
          whoopLoadFailed={whoopLoadFailed}
          onRetryWhoop={onRetryWhoop}
          onConnectWhoop={onConnectWhoop}
          onDisconnectWhoop={onDisconnectWhoop}
        >
          <RecapCard
            userId={userId} day={viewDate} isToday={isToday} rides={rides} ridesStatus={ridesStatus} onRetryRides={onRetryRides}
            liveRecovery={liveRecovery} whoopConnected={Boolean(whoopStatus?.connected)}
          />
        </DayOverview>
      ) : (
        <div className="card px-5 py-8 text-center text-sm" style={{ color: 'var(--color-text-muted)' }}>
          {status === 'error' ? (
            <>Couldn't load this day's schedule.{' '}
              <button onClick={retry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
            </>
          ) : 'Loading your day…'}
        </div>
      )}
    </div>
  )
}
