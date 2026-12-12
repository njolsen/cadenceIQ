import { useState, useEffect, useRef, useMemo } from 'react'
import Avatar from '../../components/Avatar'
import RaceCategoryBadges from '../../components/RaceCategoryBadges'
import RidesStatus from '../../components/RidesStatus'
import { useProfile } from '../../context/ProfileContext'
import { useAuth } from '../../context/AuthContext'
import { useStrava } from '../../context/StravaContext'
import { loadSeason, saveSeasonDates, saveSeasonPlan, addRace, updateRace, removeRace } from '../../services/seasonApi'
import { loadWorkouts, addWorkout, updateWorkout, removeWorkout } from '../../services/workoutsApi'
import { createPlan, loadActivePlan, removePlan } from '../../services/plansApi'
import PlanBar from './calendar/PlanBar'
import PlanFileGuide from './calendar/PlanFileGuide'
import PlanUpload from './calendar/upload/PlanUpload'
import BuildMyPlan from './calendar/build/BuildMyPlan'
import { loadDay, saveDay } from '../../services/scheduleApi'
import { loadRides } from '../../services/ridesApi'
import { toIsoDate, todayIso } from '../../lib/dates'
import { getWhoopStatus, getWhoopRecovery, connectWhoop, WHOOP_DISCONNECTED } from '../../services/whoopApi'
import { syncWhoopDays } from '../../services/recoveryApi'
import AnalyticsSection from '../analytics/AnalyticsSection'
import ActivityDetailModal from './ActivityDetailModal'
import WeeklyCalendar from './calendar/WeeklyCalendar'
import OverviewTab from './overview/OverviewTab'
import CoachPanel from './coach/CoachPanel'
import GettingStarted from './GettingStarted'
import { useGoogleCalendar } from './useGoogleCalendar'
import SeasonArc from './season/SeasonArc'
import SeasonViewModal from './season/SeasonViewModal'
import SeasonPlanStrip from './season/SeasonPlanStrip'
import { seasonPlan, usualWeek } from './season/seasonPlan'
import { raceForecasts } from './season/raceForecast'

const TABS = ['Overview', 'Training & Racing Calendar', 'Analytics']

export default function AthleteSection() {
  const { profile } = useProfile()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [activeTab, setActiveTab]       = useState('Overview')
  const [analyticsTab, setAnalyticsTab] = useState('Load')     // the Analytics tab to open on
  const [coachOpen, setCoachOpen]       = useState(false)      // the coach chat (CIQ-72)
  const [seasonData, setSeasonData]     = useState({ season: null, races: [] }) // season: { id, start, end } | null
  const [dataError, setDataError]   = useState(null)
  const [showSeasonDateModal, setShowSeasonDateModal] = useState(false) // false | the tab to open on
  const [activityByDate, setActivityByDate] = useState({})
  const [ridesStatus, setRidesStatus]   = useState('loading') // 'loading' | 'ready' | 'saved' | 'error'
  const [ridesFtp, setRidesFtp]         = useState(null)      // the FTP the loaded rides were scored with
  const ridesRequest = useRef(0)
  const [todayDate]                     = useState(todayIso) // fixed for the session (see Known gaps)
  const [today, setToday]               = useState(null)    // today's schedule day; null until loaded
  const [todayStatus, setTodayStatus]   = useState('loading') // 'loading' | 'ready' | 'error'
  const [todayReload, setTodayReload]   = useState(0)
  const todayRef  = useRef(null)
  const daySaves  = useRef(Promise.resolve())
  const [workouts, setWorkouts]         = useState({}) // planned bike / gym / plan items by date
  const [trainingPlan, setTrainingPlan] = useState(undefined) // the active training plan (CIQ-85) | null (none) | undefined (loading)
  const [showPlanGuide, setShowPlanGuide] = useState(false)
  const [showPlanUpload, setShowPlanUpload] = useState(false)
  const [builtPlan, setBuiltPlan] = useState(null) // the coach's plan (CIQ-93), opened at Check
  const [showBuildPlan, setShowBuildPlan] = useState(false)
  const [seasonLoaded, setSeasonLoaded] = useState(false)
  const [legacyEvents, setLegacyEvents] = useState([]) // races found in the old workouts file
  const [activityModal, setActivityModal] = useState(null) // { all: [...], primary: {...}, ... }

  // Whoop live data — null = not connected / not yet fetched
  const [whoopStatus, setWhoopStatus] = useState({ connected: false, checked: false })
  const [whoopLive,   setWhoopLive]   = useState(null)
  const [whoopError,  setWhoopError]  = useState(null)
  const [whoopLoadFailed, setWhoopLoadFailed] = useState(false)

  // On mount: check for OAuth redirect (?whoop=connected or ?whoop_error=...) + fetch status
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const oauthError = params.get('whoop_error')
    if (oauthError) {
      setWhoopError(decodeURIComponent(oauthError))
      window.history.replaceState({}, '', window.location.pathname)
    } else if (params.get('whoop') === 'connected') {
      window.history.replaceState({}, '', window.location.pathname)
    }
    getWhoopStatus().then(status => {
      setWhoopStatus(status)
      if (!status.connected) return
      fetchWhoopRecovery()
      // Save recent days to recovery_days (180 days the first time) so past days keep their
      // recovery. Background work: a failure only means past days stay as last saved.
      syncWhoopDays(userId).catch(err => console.warn('Whoop days not saved:', err.message))
    }).catch(() => setWhoopStatus({ connected: false }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Disconnected here or from Settings.
  useEffect(() => {
    function onDisconnected() {
      setWhoopStatus({ connected: false })
      setWhoopLive(null)
      setWhoopLoadFailed(false)
    }
    window.addEventListener(WHOOP_DISCONNECTED, onDisconnected)
    return () => window.removeEventListener(WHOOP_DISCONNECTED, onDisconnected)
  }, [])

  function fetchWhoopRecovery() {
    setWhoopLoadFailed(false)
    getWhoopRecovery()
      .then(data => setWhoopLive(data))
      .catch(() => setWhoopLoadFailed(true))
  }

  // TSS is scored with the athlete's FTP, so a new FTP means rescoring every ride.
  useEffect(() => {
    refreshActivities()
  }, [profile.ftp]) // eslint-disable-line react-hooks/exhaustive-deps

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

  function refreshActivities() {
    const today = new Date()
    const twoYearsAgo = new Date(today)
    twoYearsAgo.setFullYear(today.getFullYear() - 2)
    const start = toIsoDate(twoYearsAgo)
    const end   = toIsoDate(today)
    // A newer request (e.g. after an FTP change) wins over a slower older one.
    const request = ++ridesRequest.current
    setRidesStatus('loading')
    loadRides(userId, start, end, profile.ftp)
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
    setDataError(null)
    let current = true
    loadSeason(userId)
      .then(data => { if (current) { setSeasonData(data); setSeasonLoaded(true) } })
      .catch(err => { if (current) setDataError(err.message) })
    loadWorkouts(userId)
      .then(data => { if (current) { setWorkouts(data.workouts); setLegacyEvents(data.legacyEvents) } })
      .catch(err => { if (current) setDataError(err.message) })
    loadActivePlan(userId)
      .then(plan => { if (current) setTrainingPlan(plan) })
      .catch(err => { if (current) setDataError(err.message) })
    return () => { current = false }
  }, [userId])

  // Today's schedule, bedtime and modifiers.
  useEffect(() => {
    let current = true
    setTodayStatus('loading')
    loadDay(userId, todayDate)
      .then(day => { if (current) { todayRef.current = day; setToday(day); setTodayStatus('ready') } })
      .catch(() => { if (current) setTodayStatus('error') })
    return () => { current = false }
  }, [userId, todayDate, todayReload])

  // Saves run one after another, each on top of the last saved day, so quick edits can't
  // overwrite each other. A failed save shows the banner and leaves the day as it was.
  // patch may be a function of the latest saved day (→ patch, or null to save nothing).
  const handleSaveToday = patch => {
    daySaves.current = daySaves.current.then(() => saveData(async () => {
      const p = typeof patch === 'function' ? patch(todayRef.current) : patch
      if (!p) return
      const saved = await saveDay(userId, { ...todayRef.current, ...p })
      todayRef.current = saved
      setToday(saved)
    }))
    return daySaves.current
  }

  const gcal = useGoogleCalendar({ todayDate, todayReady: todayStatus === 'ready', saveToday: handleSaveToday })

  // Races from the old workouts file join the race list once, unless already there.
  useEffect(() => {
    if (!seasonLoaded || !legacyEvents.length) return
    const have = new Set(seasonData.races.map(r => `${r.date}|${r.name.trim().toLowerCase()}`))
    for (const e of legacyEvents) if (!have.has(`${e.date}|${e.name.trim().toLowerCase()}`)) handleAddRace(e)
    setLegacyEvents([])
  }, [seasonLoaded, legacyEvents]) // eslint-disable-line react-hooks/exhaustive-deps

  function saveData(action) {
    setDataError(null)
    return action().catch(err => setDataError(err.message))
  }
  const handleSaveSeasonDates = dates => saveData(async () => {
    const season = await saveSeasonDates(userId, seasonData.season, dates)
    setSeasonData(prev => ({ ...prev, season }))
  })
  const plan = useMemo(() => seasonPlan(seasonData), [seasonData])
  const rideLoads = useMemo(() => Object.entries(activityByDate).flatMap(([date, rides]) => rides.map(r => ({ date, est_tss: r.est_tss }))), [activityByDate])
  const usual = useMemo(() => usualWeek(rideLoads, todayDate), [rideLoads, todayDate])
  // Race-day form for each upcoming race (CIQ-37), from today's fitness and the planned load.
  const forecasts = useMemo(() => raceForecasts({ races: seasonData.races, workouts, weeks: plan.weeks, rides: rideLoads, day: todayDate }),
    [seasonData.races, workouts, plan, rideLoads, todayDate])
  // The season plan (CIQ-36) is computed from the season and races, so it re-plans whenever
  // they change; only its settings and week edits are saved. → true when saved.
  const handleSaveSeasonPlan = plan => saveData(async () => {
    const season = await saveSeasonPlan(userId, seasonData.season, plan)
    setSeasonData(prev => ({ ...prev, season }))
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
  // Remove plan (CIQ-85): its sessions from today on go, earlier ones stay. → true | undefined
  const handleRemovePlan = () => saveData(async () => {
    const planId = trainingPlan.id
    await removePlan(userId, planId, todayDate)
    setWorkouts(prev => Object.fromEntries(Object.entries(prev).map(([d, items]) => [d, d < todayDate ? items : items.filter(w => w.planId !== planId)])))
    setTrainingPlan(null)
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
  const planOverlays = (
    <>
      {showBuildPlan && (
        <BuildMyPlan races={seasonData.races ?? []} activityByDate={activityByDate} today={todayDate}
          onClose={() => setShowBuildPlan(false)} onUpload={() => { setShowBuildPlan(false); setBuiltPlan(null); setShowPlanUpload(true) }}
          onBuilt={draft => { setShowBuildPlan(false); setBuiltPlan(draft); setShowPlanUpload(true) }} />
      )}
      {showPlanUpload && (
        <PlanUpload races={seasonData.races ?? []} workouts={workouts} today={todayDate} built={builtPlan} onSave={handleCreatePlan}
          onClose={() => { setShowPlanUpload(false); setBuiltPlan(null) }} onOpenGuide={() => setShowPlanGuide(true)} onBuildPlan={openBuildPlan} />
      )}
      {showPlanGuide && <PlanFileGuide onClose={() => setShowPlanGuide(false)} onBuildPlan={openBuildPlan} />}
    </>
  )

  const pageHeader = (
    <div className="flex items-end justify-between mb-6">
      <div className="flex items-center gap-3">
        <Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={52} />
        <div>
          <p className="section-title mb-1">Athlete</p>
          <h1 className="text-2xl font-semibold">{`${profile.firstName} ${profile.lastName}`.trim() || 'Your profile'}</h1>
          <RaceCategoryBadges categories={profile.raceCategories} />
        </div>
      </div>
      <button onClick={() => setCoachOpen(true)} className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold"
        style={{ border: '1px solid rgb(var(--rgb-blue) / 0.4)', color: 'var(--color-blue-text)', backgroundColor: 'var(--color-surface)' }}>Ask the coach</button>
      <CoachPanel open={coachOpen} onClose={() => setCoachOpen(false)}
        onGo={key => (key === 'overview' ? setActiveTab('Overview') : key === 'calendar' ? setActiveTab('Training & Racing Calendar') : (setAnalyticsTab(key), setActiveTab('Analytics')))} />
    </div>
  )

  const subTabs = (
    <div
      className="flex items-center gap-0.5 px-1.5 py-1.5 rounded-2xl mb-6"
      style={{ backgroundColor: 'var(--color-navy)' }}
    >
      {TABS.map(tab => (
        <button
          key={tab}
          onClick={() => { setActiveTab(tab); setAnalyticsTab('Load') }}
          className="px-4 py-1.5 rounded-xl text-sm font-medium transition-all"
          style={{
            backgroundColor: activeTab === tab ? 'var(--color-white)' : 'transparent',
            color:            activeTab === tab ? 'var(--color-navy)' : 'var(--color-white)',
          }}
        >
          {tab}
        </button>
      ))}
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
      <div className="max-w-6xl w-full mx-auto px-6 pt-6">
        {pageHeader}
        {subTabs}
        <AnalyticsSection key={analyticsTab} embedded initialTab={analyticsTab} />
      </div>
    )
  }

  if (activeTab === 'Training & Racing Calendar') {
    return (
      <div className="sm:h-full flex flex-col sm:overflow-hidden">
        {/* Static: header + tabs + season arc — constrained width (on a phone the page scrolls past them) */}
        <div className="shrink-0 max-w-6xl w-full mx-auto px-6 pt-6">
          {pageHeader}
          {subTabs}
          {seasonBanner}
          {ridesStatus !== 'ready' && (
            <div className="mb-4"><RidesStatus status={ridesStatus} onRetry={refreshActivities} /></div>
          )}
          <div className="card mb-4 px-6 py-3">
            <SeasonArc seasonData={seasonData} onEditDates={() => setShowSeasonDateModal('my_races')} onSetupSeason={() => setShowSeasonDateModal('my_races')} />
            <SeasonPlanStrip plan={plan} forecasts={forecasts} activityByDate={activityByDate} today={todayDate}
              onEdit={() => setShowSeasonDateModal('plan')} onOpenRaces={() => setShowSeasonDateModal('my_races')} />
          </div>
          {trainingPlan && (
            <PlanBar plan={trainingPlan} workouts={workouts} activityByDate={activityByDate} races={seasonData.races ?? []} today={todayDate} onRemove={handleRemovePlan} />
          )}
          {trainingPlan === null && (
            <div className="card mb-4 px-5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <span className="section-title">Plan</span>
              <span style={{ color: 'var(--color-text-muted)' }}>No training plan yet. Have one, or want one built around you?</span>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto">
                <button onClick={() => setShowPlanGuide(true)} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>How to make a plan file</button>
                <button onClick={openBuildPlan} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Build my plan</button>
                <button onClick={() => setShowPlanUpload(true)} className="text-[12px] font-semibold px-3 py-1 rounded-full" style={{ color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>Upload my plan</button>
              </span>
            </div>
          )}
        </div>
        {/* Calendar fills the remaining height, full width; on a phone it's one screen tall below the nav */}
        <div className="h-[calc(100dvh-56px)] shrink-0 sm:h-auto sm:flex-1 sm:shrink overflow-hidden px-4 pb-4">
          <WeeklyCalendar
            seasonData={seasonData}
            seasonWeeks={plan.weeks}
            activityByDate={activityByDate}
            athleteFtp={profile.ftp}
            today={today}
            whoopLive={whoopLive}
            onAddRace={handleAddRace}
            onUpdateRace={handleUpdateRace}
            onRemoveRace={handleRemoveRace}
            workouts={workouts}
            onAddWorkout={handleAddWorkout}
            onUpdateWorkout={handleUpdateWorkout}
            onRemoveWorkout={handleRemoveWorkout}
            scheduleBlocks={today?.blocks ?? []}
            onActivitySelect={day => setActivityModal(day)}
            onActivitiesChanged={refreshActivities}
          />
        </div>
        {showSeasonDateModal && (
          <SeasonViewModal
            season={seasonData.season}
            races={seasonData.races ?? []}
            initialTab={showSeasonDateModal}
            forecasts={forecasts}
            usual={usual}
            today={todayDate}
            onSavePlan={handleSaveSeasonPlan}
            onClose={() => setShowSeasonDateModal(false)}
            onSaveDates={handleSaveSeasonDates}
            onAddRace={handleAddRace}
            onRemoveRace={handleRemoveRace}
            onUpdateRace={handleUpdateRace}
          />
        )}
        {planOverlays}
        {activityModal && (
          <ActivityDetailModal day={activityModal} ftp={ridesFtp} onClose={() => setActivityModal(null)} />
        )}
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      {pageHeader}
      {subTabs}
      {seasonBanner}
      {gcal.connectError && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.1)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }}
        >
          <span><strong>Google Calendar connection failed:</strong> {gcal.connectError}</span>
          <button onClick={gcal.clearConnectError} className="ml-4 opacity-60 hover:opacity-100">✕</button>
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
          onRetryToday={() => setTodayReload(n => n + 1)}
          onSaveToday={handleSaveToday}
          calendarSync={gcal.connected ? gcal : null}
          workouts={workouts}
          activityByDate={activityByDate}
          races={seasonData.races ?? []}
          onOpenCalendar={() => setActiveTab('Training & Racing Calendar')}
          onOpenAnalytics={tab => { setAnalyticsTab(tab); setActiveTab('Analytics') }}
          onAddWorkout={handleAddWorkout}
          onRemoveWorkout={handleRemoveWorkout}
          ridesStatus={ridesStatus}
          onRetryRides={refreshActivities}
          whoopStatus={whoopStatus}
          whoopLive={whoopLive}
          whoopLoadFailed={whoopLoadFailed}
          onRetryWhoop={fetchWhoopRecovery}
          onConnectWhoop={() => connectWhoop().catch(err => setWhoopError(err.message))}
          onUploadPlan={trainingPlan === null ? () => setShowPlanUpload(true) : null}
          onBuildPlan={trainingPlan === null ? openBuildPlan : null}
        />
      )}
      {planOverlays}
    </div>
  )
}
