import { useState, useEffect, useEffectEvent, useRef, useMemo } from 'react'
import { useLoad } from '../../hooks/useLoad'
import RaceCategoryBadges from '../../components/RaceCategoryBadges'
import RidesStatus from '../../components/RidesStatus'
import { useProfile } from '../../context/ProfileContext'
import { useAuth } from '../../context/AuthContext'
import { useStrava } from '../../context/StravaContext'
import { loadSeason, saveSeasonDates, saveSeasonPlan, startNextSeason, addRace, updateRace, removeRace } from '../../services/seasonApi'
import { loadWorkouts, addWorkout, updateWorkout, removeWorkout, removeWorkouts } from '../../services/workoutsApi'
import { createPlan, loadActivePlan, removePlan, saveCtlTarget, savePlanWeeks } from '../../services/plansApi'
import PlanFileGuide from './calendar/PlanFileGuide'
import CalendarHeader from './calendar/CalendarHeader'
import PlanUpload from './calendar/upload/PlanUpload'
import BuildMyPlan from './calendar/build/BuildMyPlan'
import { planRemoval } from './calendar/planProgress'
import { loadDay, saveDay } from '../../services/scheduleApi'
import { loadRides, RIDES_CHANGED } from '../../services/ridesApi'
import { toIsoDate } from '../../lib/dates'
import { useToday } from '../../hooks/useToday'
import { loadRecoveryDays } from '../../services/recoveryApi'
import { useWearable } from './useWearable'
import AnalyticsSection from '../analytics/AnalyticsSection'
import ActivityDetailModal from './ActivityDetailModal'
import WeeklyCalendar from './calendar/WeeklyCalendar'
import OverviewTab from './overview/OverviewTab'
import { BASELINE_DAYS } from './overview/readiness'
import { addDays, pmcSeries } from '../../lib/pmc'
import { GO_OVERVIEW } from '../../lib/nav'
import { FREE_RIDE, startRide } from '../../lib/ride/ride'
import { Bike } from 'lucide-react'
import CoachPanel from './coach/CoachPanel'
import { APP_LAYOUT } from '../../lib/native'
import GettingStarted from './GettingStarted.jsx'
import { useCalendars } from './useCalendars'
import { useTimeOff } from './useTimeOff'
import { calendarNotes } from './overview/planAdjust'
import SeasonViewModal from './season/SeasonViewModal'
import { seasonPlan, usualWeek } from './season/seasonPlan'
import { planSeason } from './season/planSeason'
import { raceForecasts } from './season/raceForecast.js'

const TABS = ['Overview', 'Training & Racing Calendar', 'Analytics']
// The tabs the first-sign-in tour points at (CIQ-191, lib/tour.js).
const TOUR_TARGET = { 'Training & Racing Calendar': 'tab-calendar', Analytics: 'tab-analytics' }

// The page's padding; tighter in the iPhone app (CIQ-306).
const PAGE_PAD = APP_LAYOUT ? 'px-3 pt-3' : 'px-6 pt-4'

export default function AthleteSection() {
  const { profile, updateProfile } = useProfile()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [activeTab, setActiveTab]       = useState('Overview')
  const [analyticsTab, setAnalyticsTab] = useState('Load')     // the Analytics tab to open on
  const [coachOpen, setCoachOpen]       = useState(false)      // the coach chat (CIQ-72)
  useEffect(() => {
    const home = () => { setActiveTab('Overview'); setAnalyticsTab('Load') }
    window.addEventListener(GO_OVERVIEW, home)
    return () => window.removeEventListener(GO_OVERVIEW, home)
  }, [])
  const [seasonData, setSeasonData]     = useState({ season: null, races: [] }) // season: { id, start, end } | null
  const [dataError, setDataError]   = useState(null)
  const [showSeasonDateModal, setShowSeasonDateModal] = useState(false) // false | the tab to open on
  const [activityByDate, setActivityByDate] = useState({})
  const [ridesStatus, setRidesStatus]   = useState('loading') // 'loading' | 'ready' | 'saved' | 'error'
  const [ridesFtp, setRidesFtp]         = useState(null)      // the FTP the loaded rides were scored with
  const ridesRequest = useRef(0)
  const todayDate                       = useToday() // moves on at midnight (CIQ-134)
  const todayRef  = useRef(null)
  const todayLoads = useRef(0)
  const daySaves  = useRef(Promise.resolve())
  const [workouts, setWorkouts]         = useState({}) // planned bike / gym / plan items by date
  const [workoutsLoaded, setWorkoutsLoaded] = useState(false)
  const [trainingPlan, setTrainingPlan] = useState(undefined) // the active training plan (CIQ-85) | null (none) | undefined (loading)
  const [showPlanGuide, setShowPlanGuide] = useState(false)
  const [showPlanUpload, setShowPlanUpload] = useState(false)
  const [builtPlan, setBuiltPlan] = useState(null) // the coach's plan (CIQ-93), opened at Check
  const [showBuildPlan, setShowBuildPlan] = useState(false)
  const [seasonLoaded, setSeasonLoaded] = useState(false)
  const [legacyEvents, setLegacyEvents] = useState([]) // races found in the old workouts file
  const [activityModal, setActivityModal] = useState(null) // { all: [...], primary: {...}, ... }

  // This morning's wearable values (Whoop live, or the Apple Health Shortcut's day, CIQ-168).
  const { whoopStatus, whoopLive, whoopLoadFailed, whoopError, setWhoopError } = useWearable(userId, todayDate, profile.healthSource)

  // TSS is scored with the athlete's FTP (and, without power, their threshold heart rate,
  // CIQ-243), so a new FTP or threshold means rescoring every ride.
  // A new day (CIQ-134) reads up to the new today.
  useEffect(() => {
    refreshActivities()
  }, [profile.ftp, profile.thresholdHr, todayDate]) // eslint-disable-line react-hooks/exhaustive-deps

  // Strava rides are read from the database, so reload once a Strava import finishes.
  // A disconnect deletes the rides saved from Strava (CIQ-40), so reload then too.
  const { state: stravaState, removedAt: stravaRemovedAt } = useStrava().sync
  const lastStravaState = useRef(stravaState)
  useEffect(() => {
    if (lastStravaState.current === 'syncing' && stravaState === 'idle') refreshActivities()
    lastStravaState.current = stravaState
  }, [stravaState]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (stravaRemovedAt) refreshActivities()
  }, [stravaRemovedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  // A history import (CIQ-148) saved rides: read them again.
  useEffect(() => {
    const reload = () => refreshActivities()
    window.addEventListener(RIDES_CHANGED, reload)
    return () => window.removeEventListener(RIDES_CHANGED, reload)
  }, [userId, profile.ftp, profile.thresholdHr]) // eslint-disable-line react-hooks/exhaustive-deps

  function refreshActivities() {
    const today = new Date()
    const twoYearsAgo = new Date(today)
    twoYearsAgo.setFullYear(today.getFullYear() - 2)
    const start = toIsoDate(twoYearsAgo)
    const end   = toIsoDate(today)
    // A newer request (e.g. after an FTP change) wins over a slower older one.
    const request = ++ridesRequest.current
    setRidesStatus('loading')
    loadRides(userId, start, end, { ftp: profile.ftp, thresholdHr: profile.thresholdHr })
      .then(data => {
        if (request !== ridesRequest.current) return
        setActivityByDate(data.byDate)
        setRidesFtp(data.ftp)
        setRidesStatus(data.status)
      })
      .catch(() => { if (request === ridesRequest.current) setRidesStatus('error') })
  }

  // Season and races are saved first, then shown; a failed save shows a banner and changes nothing.
  useEffect(() => {
    let current = true
    loadSeason(userId)
      .then(data => { if (current) { setSeasonData(data); setSeasonLoaded(true) } })
      .catch(err => { if (current) setDataError(err.message) })
    loadWorkouts(userId)
      .then(data => { if (current) { setWorkouts(data.workouts); setLegacyEvents(data.legacyEvents); setWorkoutsLoaded(true) } })
      .catch(err => { if (current) setDataError(err.message) })
    loadActivePlan(userId)
      .then(plan => { if (current) { setTrainingPlan(plan); openPlanStart(plan) } })
      .catch(err => { if (current) setDataError(err.message) })
    return () => { current = false }
  }, [userId])

  // The last 30 days of saved wearable recovery: readiness reads this morning's recovery
  // against the rider's own usual (CIQ-123), Why? reads HRV / resting HR / sleep against it.
  // Optional: without it the wearable is read against a typical recovery.
  const [recoveryHistory, setRecoveryHistory] = useState(null)
  useEffect(() => {
    let current = true
    loadRecoveryDays(userId, addDays(todayDate, -BASELINE_DAYS), addDays(todayDate, -1), profile.healthSource)
      .then(days => { if (current) setRecoveryHistory(days) })
      .catch(() => {})
    return () => { current = false }
  }, [userId, todayDate, profile.healthSource])

  // Today's schedule, bedtime and modifiers. Nothing saves until the day is loaded (a new day
  // at midnight, CIQ-134); the day before stays on screen meanwhile.
  const todayLoad = useLoad(`${userId}|${todayDate}`, () => {
    const load = ++todayLoads.current
    todayRef.current = null
    return loadDay(userId, todayDate).then(day => {
      if (load === todayLoads.current) todayRef.current = day
      return day
    })
  }, { keep: true })
  const today = todayLoad.value ?? null // today's schedule day; null until loaded
  const todayStatus = todayLoad.status === 'idle' ? 'loading' : todayLoad.status // 'loading' | 'ready' | 'error'

  // Saves run one after another, each on top of the last saved day, so quick edits can't
  // overwrite each other. A failed save shows the banner and leaves the day as it was.
  // patch may be a function of the latest saved day (→ patch, or null to save nothing).
  const handleSaveToday = patch => {
    daySaves.current = daySaves.current.then(() => saveData(async () => {
      if (!todayRef.current) return // still loading: never saved onto the day before
      const p = typeof patch === 'function' ? patch(todayRef.current) : patch
      if (!p) return
      const saved = await saveDay(userId, { ...todayRef.current, ...p })
      todayRef.current = saved
      todayLoad.set(saved)
    }))
    return daySaves.current
  }

  const calendars = useCalendars({ userId, todayDate, today, todayReady: todayStatus === 'ready', saveToday: handleSaveToday, timezone: profile?.timezone })

  // Races from the old workouts file join the race list once, unless already there.
  const legacyAdded = useRef(false)
  useEffect(() => {
    if (!seasonLoaded || !legacyEvents.length || legacyAdded.current) return
    legacyAdded.current = true
    const have = new Set(seasonData.races.map(r => `${r.date}|${r.name.trim().toLowerCase()}`))
    for (const e of legacyEvents) if (!have.has(`${e.date}|${e.name.trim().toLowerCase()}`)) handleAddRace(e)
  }, [seasonLoaded, legacyEvents]) // eslint-disable-line react-hooks/exhaustive-deps

  function saveData(action) {
    setDataError(null)
    return action().catch(err => setDataError(err.message))
  }
  const handleSaveSeasonDates = dates => saveData(async () => {
    const season = await saveSeasonDates(userId, seasonData.season, dates)
    setSeasonData(prev => ({ ...prev, season }))
  })
  // An active training plan is the season's plan (CIQ-222); else the blocks laid back from A races (CIQ-36).
  const plan = useMemo(() => (trainingPlan ? planSeason({ plan: trainingPlan, races: seasonData.races ?? [] }) : seasonPlan(seasonData)), [trainingPlan, seasonData])
  const rideLoads = useMemo(() => Object.entries(activityByDate).flatMap(([date, rides]) => rides.map(r => ({ date, est_tss: r.est_tss }))), [activityByDate])
  const usual = useMemo(() => usualWeek(rideLoads, todayDate), [rideLoads, todayDate])
  // Today's fitness, for the target CTL and its path (CIQ-184); null until the rides are in.
  // Nothing to draw yet (CIQ-293): everything loaded, and no plan, no rides, no races and no sessions.
  const calendarEmpty = ['ready', 'saved'].includes(ridesStatus) && seasonLoaded && workoutsLoaded && trainingPlan === null
    && Object.values(activityByDate).every(rides => !rides.length) && (seasonData.races ?? []).length === 0 && Object.values(workouts).every(items => !items.length)
  const todayCtl = useMemo(() => (['ready', 'saved'].includes(ridesStatus) ? pmcSeries(rideLoads, todayDate).at(-1)?.ctl ?? null : null), [ridesStatus, rideLoads, todayDate])
  // Race-day form for each upcoming race (CIQ-37), from today's fitness and the planned load.
  // The plan around time off (CIQ-182): what every screen reads as planned (the calendar shows the
  // plan as written, with the changes marked).
  const timeOff = useTimeOff({ userId, todayDate, today, saveToday: handleSaveToday, workouts, races: seasonData.races, trainingPlan })
  const planned = timeOff.plan.workouts
  const updateTimeOff = (ep, change) => saveData(() => timeOff.update(ep, change))
  const timeOffNotes = useMemo(() => calendarNotes(timeOff.plan), [timeOff.plan])
  const forecasts = useMemo(() => raceForecasts({ races: seasonData.races, workouts: planned, weeks: plan.weeks, rides: rideLoads, day: todayDate }),
    [seasonData.races, planned, plan, rideLoads, todayDate])
  // The season plan (CIQ-36) is computed from the season and races, so it re-plans whenever
  // they change; only its settings and week edits are saved. → true when saved.
  const handleSaveSeasonPlan = plan => saveData(async () => {
    const season = await saveSeasonPlan(userId, seasonData.season, plan)
    setSeasonData(prev => ({ ...prev, season }))
    return true
  }).then(ok => ok === true)
  const handleStartNextSeason = next => saveData(async () => { // CIQ-144: the old season stays, as past
    const season = await startNextSeason(userId, next)
    setSeasonData(prev => ({ ...prev, season, pastSeasons: [...(prev.pastSeasons ?? []), prev.season].filter(Boolean) }))
    return true
  }).then(ok => ok === true)
  const handleAddRace = race => saveData(async () => {
    const saved = await addRace(userId, race)
    setSeasonData(prev => ({ ...prev, races: [...prev.races, saved] }))
  })
  const handleUpdateRace = (id, patch) => saveData(async () => {
    const saved = await updateRace(userId, id, patch)
    setSeasonData(prev => ({ ...prev, races: prev.races.map(r => r.id === id ? saved : r) }))
  })
  const handleRemoveRace = id => saveData(async () => {
    await removeRace(userId, id)
    setSeasonData(prev => ({ ...prev, races: prev.races.filter(r => r.id !== id) }))
  })

  // Resolve to the saved item / true, or undefined when the save failed (the banner shows why).
  const handleAddWorkout = (date, item) => saveData(async () => {
    const saved = await addWorkout(userId, date, item)
    setWorkouts(prev => ({ ...prev, [date]: [...(prev[date] ?? []), saved] }))
    return saved
  })
  const handleUpdateWorkout = (date, item) => saveData(async () => {
    const saved = await updateWorkout(userId, date, item)
    setWorkouts(prev => {
      const next = Object.fromEntries(Object.entries(prev).map(([d, items]) => [d, items.filter(w => w.id !== item.id)]))
      next[date] = [...(next[date] ?? []), saved]
      return next
    })
  })
  const handleRemoveWorkout = (date, id) => saveData(async () => {
    await removeWorkout(userId, id)
    setWorkouts(prev => ({ ...prev, [date]: (prev[date] ?? []).filter(w => w.id !== id) }))
    return true
  })
  // Clear week (CIQ-223): the chosen planned items, in one delete. → true | undefined
  const handleClearWorkouts = ids => saveData(async () => {
    await removeWorkouts(userId, ids)
    setWorkouts(prev => Object.fromEntries(Object.entries(prev).map(([d, items]) => [d, items.filter(w => !ids.includes(w.id))])))
    return true
  })
  // Remove plan (CIQ-85, CIQ-213): its sessions from today on go (from tomorrow once today's is
  // ridden, planRemoval()), earlier ones stay. → true | undefined
  const handleRemovePlan = () => saveData(async () => {
    const planId = trainingPlan.id
    const { from } = planRemoval({ plan: trainingPlan, workouts, activityByDate, today: todayDate })
    await removePlan(userId, planId, from)
    setWorkouts(prev => Object.fromEntries(Object.entries(prev).map(([d, items]) => [d, d < from ? items : items.filter(w => w.planId !== planId)])))
    setTrainingPlan(null)
    return true
  })
  // The plan's target CTL path (CIQ-184), set or cleared from the plan bar. → true when saved.
  const handleSaveCtlTarget = path => saveData(async () => {
    const ctlTarget = await saveCtlTarget(userId, trainingPlan.id, path)
    setTrainingPlan(p => ({ ...p, ctlTarget }))
    return true
  })
  const handleSavePlanWeeks = weeks => saveData(async () => {
    const saved = await savePlanWeeks(userId, trainingPlan.id, weeks)
    setTrainingPlan(p => ({ ...p, weeks: saved }))
    return true
  })
  // Upload my plan (CIQ-87): the plan and its sessions are saved in one step, then shown on the
  // calendar. → an error message for the upload screen, or null.
  async function handleCreatePlan(plan, sessions) {
    try {
      const saved = await createPlan(userId, plan, sessions)
      setWorkouts(prev => {
        const next = { ...prev }
        for (const [d, items] of Object.entries(saved.sessions)) next[d] = [...(next[d] ?? []), ...items]
        return next
      })
      setTrainingPlan(saved.plan)
      setShowPlanUpload(false)
      setBuiltPlan(null)
      setActiveTab('Training & Racing Calendar')
      return null
    } catch (e) {
      return e.message
    }
  }

  // Build my plan (CIQ-92), the plan upload and the plan-file guide (the guide opens on top).
  const openBuildPlan = () => { setShowPlanGuide(false); setShowPlanUpload(false); setShowBuildPlan(true) }

  // The flow the rider picked at first sign-in (CIQ-102: Build my plan / Upload my plan), opened
  // once the plan has loaded and there isn't one, then cleared so it doesn't open again.
  const openPlanStart = useEffectEvent(plan => {
    const planStart = profile.onboarding?.planStart ?? null
    if (!planStart) return
    if (plan === null) {
      setActiveTab('Training & Racing Calendar')
      if (planStart === 'build') setShowBuildPlan(true)
      else setShowPlanUpload(true)
    }
    updateProfile({ onboarding: { ...profile.onboarding, planStart: null } }).catch(() => {})
  })
  const planOverlays = (
    <>
      {showBuildPlan && (
        <BuildMyPlan races={seasonData.races ?? []} activityByDate={activityByDate} today={todayDate}
          onClose={() => setShowBuildPlan(false)} onUpload={() => { setShowBuildPlan(false); setBuiltPlan(null); setShowPlanUpload(true) }}
          onBuilt={draft => { setShowBuildPlan(false); setBuiltPlan(draft); setShowPlanUpload(true) }} />
      )}
      {showPlanUpload && (
        <PlanUpload races={seasonData.races ?? []} workouts={workouts} today={todayDate} built={builtPlan} ctl={todayCtl} onSave={handleCreatePlan}
          onClose={() => { setShowPlanUpload(false); setBuiltPlan(null) }} onOpenGuide={() => setShowPlanGuide(true)} onBuildPlan={openBuildPlan} />
      )}
      {showPlanGuide && <PlanFileGuide onClose={() => setShowPlanGuide(false)} onBuildPlan={openBuildPlan} />}
    </>
  )

  const coachButton = (
    <>
      <button onClick={() => setCoachOpen(true)} data-tour="coach" className={`shrink-0 ${APP_LAYOUT ? 'rounded' : 'rounded-full'} px-3 sm:px-4 py-1.5 text-sm font-semibold`} aria-label="Ask the coach"
        style={{ border: '1px solid rgb(var(--rgb-blue) / 0.4)', color: 'var(--color-blue-text)', backgroundColor: 'var(--color-surface)' }}><span className="sm:hidden">Coach</span><span className="hidden sm:inline">Ask the coach</span></button>
      <CoachPanel open={coachOpen} onClose={() => setCoachOpen(false)}
        onGo={key => (key === 'overview' ? setActiveTab('Overview') : key === 'calendar' ? setActiveTab('Training & Racing Calendar') : (setAnalyticsTab(key), setActiveTab('Analytics')))} />
    </>
  )

  const tabButtons = (
    <>
      {TABS.map(tab => (
        <button
          key={tab}
          role="tab"
          aria-selected={activeTab === tab}
          data-tour={TOUR_TARGET[tab]}
          onClick={() => { setActiveTab(tab); setAnalyticsTab('Load') }}
          className={APP_LAYOUT
            ? `tab-pill whitespace-nowrap -mb-px ${activeTab === tab ? 'active' : ''}`
            : `whitespace-nowrap px-3 sm:px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${activeTab === tab ? 'btn-primary-fill' : ''}`}
          style={APP_LAYOUT || activeTab === tab ? undefined : { color: 'var(--color-icon)' }}
        >
          {tab === 'Training & Racing Calendar' ? <><span className="sm:hidden">Calendar</span><span className="hidden sm:inline">{tab}</span></> : tab}
        </button>
      ))}
    </>
  )

  // The page top is one row on every tab (tabs, the rider's race categories, Free ride (CIQ-228, on the calendar tab), Ask the coach), in the
  // same place, so switching tabs never moves the tabs (CIQ-121); the calendar starts high (CIQ-101).
  const pageTop = (
    <div className={`flex items-end justify-between gap-2 sm:gap-4 ${APP_LAYOUT ? 'mb-3' : 'mb-4 items-center'}`} style={APP_LAYOUT ? { borderBottom: 'var(--border)' } : undefined}>
      {/* The website (CIQ-321): the three tabs are a glass segmented control */}
      <div className={APP_LAYOUT ? 'flex items-center gap-4 sm:gap-6 min-w-0 overflow-x-auto' : 'card flex items-center gap-1 p-1 min-w-0 overflow-x-auto'}
        style={APP_LAYOUT ? undefined : { borderRadius: 'var(--radius-full)' }} role="tablist">{tabButtons}</div>
      <div className="pb-1.5 shrink-0 flex items-center gap-2 sm:gap-3">
        <RaceCategoryBadges categories={profile.raceCategories} className="hidden md:flex" />
        {activeTab === 'Training & Racing Calendar' && <button onClick={() => startRide(FREE_RIDE)} className={`shrink-0 ${APP_LAYOUT ? 'rounded' : 'rounded-full'} px-3 sm:px-4 py-1.5 text-sm font-semibold flex items-center gap-1.5`} aria-label="Free ride"
          style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}><Bike size={16} strokeWidth={1.75} aria-hidden="true" /><span className="hidden sm:inline">Free ride</span></button>}
        {coachButton}
      </div>
    </div>
  )

  const seasonBanner = dataError && (
    <div
      className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
      style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}
    >
      <span>{dataError}. Check your connection and try again.</span>
      <button onClick={() => setDataError(null)} className="ml-4 opacity-60 hover:opacity-100">✕</button>
    </div>
  )

  if (activeTab === 'Analytics') {
    return (
      <div className={`max-w-6xl w-full mx-auto ${PAGE_PAD}`}>
        {pageTop}
        <AnalyticsSection key={analyticsTab} embedded initialTab={analyticsTab} timeOffPlan={timeOff.plan} ctlTarget={trainingPlan?.ctlTarget ?? null} />
      </div>
    )
  }

  if (activeTab === 'Training & Racing Calendar') {
    return (
      <div className="sm:h-full flex flex-col sm:overflow-hidden">
        {/* Static: header + tabs + season arc — constrained width (on a phone the page scrolls past them) */}
        <div className={`shrink-0 max-w-6xl w-full mx-auto ${PAGE_PAD}`}>
          {pageTop}
          {seasonBanner}
          {ridesStatus !== 'ready' && (
            <div className="mb-4"><RidesStatus status={ridesStatus} onRetry={refreshActivities} /></div>
          )}
          <CalendarHeader seasonData={seasonData} plan={plan} forecasts={forecasts} trainingPlan={trainingPlan}
            workouts={workouts} activityByDate={activityByDate} today={todayDate} usual={usual} onStartNextSeason={handleStartNextSeason}
            onOpenSeason={() => setShowSeasonDateModal('my_races')} onEditPlan={() => setShowSeasonDateModal('plan')}
            ctl={todayCtl} onSaveCtlTarget={handleSaveCtlTarget}
            onRemovePlan={handleRemovePlan} onBuildPlan={openBuildPlan} onUploadPlan={() => setShowPlanUpload(true)}
            onPlanGuide={() => setShowPlanGuide(true)} />
        </div>
        {/* Calendar fills the remaining height, full width; on a phone it's one screen tall below the nav */}
        <div className={`${APP_LAYOUT ? 'app-calendar' : 'h-[calc(100dvh-56px)]'} shrink-0 sm:h-auto sm:flex-1 sm:shrink overflow-hidden ${APP_LAYOUT ? 'px-2 pb-2' : 'px-4 pb-4'}`}>
          <WeeklyCalendar
            todayDate={todayDate}
            seasonData={seasonData}
            seasonWeeks={plan.weeks}
            trainingPlan={trainingPlan}
            recoveryHistory={recoveryHistory}
            activityByDate={activityByDate}
            athleteFtp={profile.ftp}
            today={today}
            whoopLive={whoopLive}
            onAddRace={handleAddRace}
            onUpdateRace={handleUpdateRace}
            onRemoveRace={handleRemoveRace}
            workouts={workouts}
            timeOffNotes={timeOffNotes}
            onAddWorkout={handleAddWorkout}
            onUpdateWorkout={handleUpdateWorkout}
            onRemoveWorkout={handleRemoveWorkout}
            onClearWorkouts={handleClearWorkouts}
            booked={calendars.booked}
            onActivitySelect={day => setActivityModal(day)}
            onActivitiesChanged={refreshActivities}
            empty={calendarEmpty}
          />
        </div>
        {showSeasonDateModal && (
          <SeasonViewModal
            season={seasonData.season}
            races={seasonData.races ?? []} pastSeasons={seasonData.pastSeasons}
            initialTab={showSeasonDateModal}
            forecasts={forecasts}
            usual={usual}
            today={todayDate}
            onSavePlan={handleSaveSeasonPlan}
            trainingPlan={trainingPlan} onSavePlanWeeks={handleSavePlanWeeks}
            onClose={() => setShowSeasonDateModal(false)}
            onSaveDates={handleSaveSeasonDates}
            onAddRace={handleAddRace}
            onRemoveRace={handleRemoveRace}
            onUpdateRace={handleUpdateRace}
          />
        )}
        {planOverlays}
        {activityModal && (
          <ActivityDetailModal day={activityModal} ftp={ridesFtp} onClose={() => setActivityModal(null)} onBikeChange={refreshActivities} />
        )}
      </div>
    )
  }

  return (
    <div className={`max-w-6xl w-full mx-auto ${PAGE_PAD} pb-6`}>
      {pageTop}
      {seasonBanner}
      {calendars.connectError && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}
        >
          <span><strong>Google Calendar connection failed:</strong> {calendars.connectError}</span>
          <button onClick={calendars.clearConnectError} className="ml-4 opacity-60 hover:opacity-100">✕</button>
        </div>
      )}
      {whoopError && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}
        >
          <span><strong>Whoop connection failed:</strong> {whoopError}</span>
          <button onClick={() => setWhoopError(null)} className="ml-4 opacity-60 hover:opacity-100">✕</button>
        </div>
      )}
      {activeTab === 'Overview' && (
        <GettingStarted
          whoop={whoopStatus.checked === false ? undefined : whoopStatus}
          season={seasonData.season}
          races={seasonData.races ?? []}
          seasonLoaded={seasonLoaded}
          onSetUpSeason={() => { setActiveTab('Training & Racing Calendar'); setShowSeasonDateModal('my_races') }}
        />
      )}
      {activeTab === 'Overview' && (
        <OverviewTab
          todayDate={todayDate}
          today={today}
          todayStatus={todayStatus}
          onRetryToday={todayLoad.reload}
          onSaveToday={handleSaveToday}
          calendarSync={calendars.connected ? calendars : null}
          workouts={planned}
          timeOff={{ ...timeOff, update: updateTimeOff }}
          activityByDate={activityByDate}
          races={seasonData.races ?? []}
          forecasts={forecasts}
          trainingPlan={trainingPlan}
          seasonWeeks={plan.weeks}
          recoveryHistory={recoveryHistory}
          onOpenCalendar={() => setActiveTab('Training & Racing Calendar')}
          onBuildPlan={openBuildPlan}
          onUploadPlan={() => setShowPlanUpload(true)}
          onOpenAnalytics={tab => { setAnalyticsTab(tab); setActiveTab('Analytics') }}
          onAddWorkout={handleAddWorkout}
          onRemoveWorkout={handleRemoveWorkout}
          ridesStatus={ridesStatus}
          onRetryRides={refreshActivities}
          whoopStatus={whoopStatus}
          whoopLive={whoopLive}
          whoopLoadFailed={whoopLoadFailed}
        />
      )}
      {planOverlays}
    </div>
  )
}
