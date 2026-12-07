import { useState, useEffect, useRef, useMemo } from 'react'
import { computeRec, recWorkoutSegs, recWorkoutBlocks, zoneColor, calcBlockDurationStandalone } from './trainingRec'
import { estTSSFromSegs } from '../../utils/trainingLoad'
import { createPortal } from 'react-dom'
import WeeklyCalendar from './WeeklyCalendar'
import SeasonSetupModal from './SeasonSetupModal'
import AnalyticsSection from '../analytics/AnalyticsSection'
import { fetchActivities } from '../../services/activitiesApi'
import { getWhoopStatus, getWhoopRecovery, connectWhoop, disconnectWhoop } from '../../services/whoopApi'
import { useProfile } from '../../context/ProfileContext'
import { useUserWorkouts } from '../../context/WorkoutsContext'
import Avatar from '../../components/Avatar'
import SeasonArc from '../../components/shared/SeasonArc'

function localToday() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

const TABS = ['Overview', 'Training & Racing Calendar', 'Analytics']

// Default season — pre-seeded so the arc renders immediately
const DEFAULT_SEASON = {
  season: { start: '2026-01-01', end: '2026-11-30' },
  races: [],
}

// ─── Activity detail modal ────────────────────────────────────────────────────

function sourceLabel(src) {
  if (src === 'zwift')  return 'Zwift'
  if (src === 'garmin') return 'Garmin'
  if (src === 'whoop')  return 'Whoop'
  return src ?? 'Unknown'
}

function StatRow({ label, value, unit }) {
  if (value == null || value === 0 || value === '') return null
  return (
    <div className="flex items-baseline justify-between py-2.5" style={{ borderBottom: '0.5px solid rgba(15,31,28,0.08)' }}>
      <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <span className="data-value text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
        {value}{unit ? <span className="font-normal text-xs ml-0.5" style={{ color: 'var(--color-text-muted)' }}>{unit}</span> : null}
      </span>
    </div>
  )
}

function ActivityDetailModal({ day, onClose }) {
  const acts = day.all ?? [day.primary]
  const fmtDate = d => {
    if (!d) return ''
    const [y, m, dd] = d.split('-').map(Number)
    return new Date(y, m - 1, dd).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ backgroundColor: 'rgba(15,31,28,0.45)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full rounded-t-2xl sm:rounded-2xl overflow-y-auto"
        style={{ backgroundColor: '#FFFFFF', boxShadow: '0 20px 60px rgba(15,31,28,0.25)', maxWidth: 400, maxHeight: '90vh' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold text-base leading-tight" style={{ color: 'var(--color-text)' }}>
                {acts[0]?.name ?? 'Activity'}
              </p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {fmtDate(acts[0]?.date)} · {sourceLabel(acts[0]?.source)}
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-sm"
              style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}
            >✕</button>
          </div>
          {/* Summary pills */}
          <div className="flex gap-2 mt-3 flex-wrap">
            <span className="data-value text-xs font-bold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'rgba(0,200,150,0.1)', color: '#00A87E' }}>
              {day.totalTSS} TSS
            </span>
            <span className="data-value text-xs px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text)' }}>
              {day.totalDuration}
            </span>
            {day.totalDist > 0 && (
              <span className="data-value text-xs px-2.5 py-1 rounded-full"
                style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text)' }}>
                {parseFloat(day.totalDist).toFixed(1)} mi
              </span>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="px-5 py-1">
          {acts.map((act, i) => (
            <div key={act.id ?? i}>
              {acts.length > 1 && (
                <p className="text-[10px] uppercase tracking-widest font-semibold mt-3 mb-1"
                  style={{ color: 'var(--color-text-muted)' }}>
                  Activity {i + 1} — {act.name}
                </p>
              )}
              <StatRow label="Duration"          value={act.duration} />
              <StatRow label="Distance"          value={act.distance_mi ? parseFloat(act.distance_mi).toFixed(1) : null} unit=" mi" />
              <StatRow label="Elevation"         value={act.elevation_ft ? Math.round(act.elevation_ft) : null} unit=" ft" />
              <StatRow label="Avg Power"         value={act.avg_power || null} unit=" W" />
              <StatRow label="Normalized Power"  value={act.normalized_power || null} unit=" W" />
              <StatRow label="Intensity Factor"  value={act.intensity_factor || null} />
              <StatRow label="TSS"               value={act.est_tss || null} />
              <StatRow label="Avg Heart Rate"    value={act.heart_rate || null} unit=" bpm" />
              <StatRow label="Max Heart Rate"    value={act.max_hr || null} unit=" bpm" />
              <StatRow label="Avg Cadence"       value={act.cadence || null} unit=" rpm" />
              <StatRow label="Calories"          value={act.calories || null} unit=" kcal" />
              <StatRow label="Whoop Strain"      value={act.strain || null} />
            </div>
          ))}
        </div>

        <div className="px-5 pb-5 pt-3">
          <button
            onClick={onClose}
            className="w-full text-sm font-semibold py-2.5 rounded-xl transition-opacity hover:opacity-80 bg-header text-white"
          >Done</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// ─── Main section ─────────────────────────────────────────────────────────────

const DEFAULT_TODAY_BLOCKS = []

export default function AthleteSection() {
  const { profile, garminStatus } = useProfile()
  const calendarRef = useRef(null)
  const [activeTab, setActiveTab]       = useState('Overview')
  const [highlightDay, setHighlightDay] = useState(null)
  const [seasonData, setSeasonData]     = useState(DEFAULT_SEASON)
  const [showSeasonModal, setShowSeasonModal]         = useState(false)
  const [showSeasonDateModal, setShowSeasonDateModal] = useState(false)
  const [activityByDate, setActivityByDate] = useState({})

  // Readiness + schedule state — persisted to localStorage per day so navigating away and back restores inputs
  const _readinessKey = `ciq_readiness_${localToday()}`
  const _readSaved = (field, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(_readinessKey) ?? '{}')[field]; return v !== undefined ? v : fallback } catch { return fallback }
  }
  const [todayBlocks,  setTodayBlocks]  = useState(() => _readSaved('blocks', DEFAULT_TODAY_BLOCKS))
  const [stress,       setStress]       = useState(() => _readSaved('stress',       'none'))
  const [injury,       setInjury]       = useState(() => _readSaved('injury',       'none'))
  const [hasCheckedIn, setHasCheckedIn] = useState(() => _readSaved('hasCheckedIn', false))
  const [bed,          setBed]          = useState(() => _readSaved('bed',          null))

  // Today's 'plan' items come from the shared workouts store (also edited by WeeklyCalendar)
  const { userWorkouts } = useUserWorkouts()
  const planEvents = useMemo(
    () => (userWorkouts[localToday()] ?? []).filter(w => w.type === 'plan'),
    [userWorkouts],
  )
  const [activityModal, setActivityModal] = useState(null)

  // Whoop live data — null = not connected / not yet fetched
  const [whoopStatus, setWhoopStatus] = useState({ connected: false })
  const [whoopLive,   setWhoopLive]   = useState(null)
  const [whoopError,  setWhoopError]  = useState(null)

  // Persist readiness state for the day — restores inputs when navigating away and back
  useEffect(() => {
    try {
      localStorage.setItem(_readinessKey, JSON.stringify({ stress, injury, hasCheckedIn, bed, blocks: todayBlocks }))
    } catch { /* storage unavailable */ }
  }, [_readinessKey, stress, injury, hasCheckedIn, bed, todayBlocks])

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
      if (status.connected) fetchWhoopRecovery()
    })
  }, [])

  function fetchWhoopRecovery() {
    getWhoopRecovery()
      .then(data => setWhoopLive(data))
      .catch(() => {})
  }

  function handleDisconnectWhoop() {
    disconnectWhoop().then(() => {
      setWhoopStatus({ connected: false })
      setWhoopLive(null)
    })
  }

  // Re-fetch only when the Garmin connection changes
  useEffect(() => {
    refreshActivities()
  }, [garminStatus.connected]) // eslint-disable-line react-hooks/exhaustive-deps

  function refreshActivities() {
    const today = new Date()
    const twoYearsAgo = new Date(today)
    twoYearsAgo.setFullYear(today.getFullYear() - 2)
    const start = twoYearsAgo.toISOString().substring(0, 10)
    const end   = today.toISOString().substring(0, 10)
    fetchActivities(start, end, profile.ftp)
      .then(data => setActivityByDate(data.byDate || {}))
      .catch(() => {})
  }

  function handleFitUpload(activity) {
    setActivityByDate(prev => {
      const date    = activity.date
      const current = prev[date] ?? []
      if (current.find(a => a.id === activity.id)) return prev // deduplicate
      return {
        ...prev,
        [date]: [...current, activity].sort((a, b) => b.moving_time_s - a.moving_time_s),
      }
    })
  }

  function goToCalendar(dayIndex) {
    setHighlightDay(dayIndex)
    setActiveTab('Calendar')
  }

  function handleAddCalendarEvent(event) {
    setSeasonData(prev => ({
      ...prev,
      races: [...(prev.races ?? []), event],
    }))
  }

  function handleRemoveCalendarEvent(eventId) {
    setSeasonData(prev => ({
      ...prev,
      races: (prev.races ?? []).filter(r => r.id !== eventId),
    }))
  }

  // Unified recommendation — computed once, shared between Overview and Calendar tabs
  const _whoopConnected  = whoopStatus.connected && whoopLive != null
  const _wake            = (_whoopConnected && whoopLive.wakeTime) ? whoopLive.wakeTime : '06:00'
  const _effectiveBed    = bed ?? '22:00'
  const _windows         = gapsFromBlocks(_wake, _effectiveBed, todayBlocks)
  const _totalFreeHours  = _windows.reduce((s, w) => s + w.duration, 0)
  const _modPenalty      = STRESS_PENALTY[stress] + INJURY_PENALTY[injury]
  const _externalScore   = Math.max(0, Math.min(100, Math.round((_totalFreeHours / 7) * 100) - _modPenalty))
  const _whoopRecovery   = _whoopConnected ? (whoopLive.recovery ?? null) : null
  const _effectiveReadiness = hasCheckedIn
    ? (_whoopRecovery != null
        ? Math.round((_whoopRecovery + _externalScore) / 2)
        : _externalScore)
    : _whoopRecovery
  const unifiedRec = computeRec({
    readinessScore: _effectiveReadiness,
    activityByDate,
    athleteFtp:     profile.ftp,
    seasonData,
    scheduleBlocks: todayBlocks,
  })

  const pageHeader = (
    <div className="flex items-end justify-between mb-6">
      <div className="flex items-center gap-3">
        <Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={52} />
        <div>
          <p className="section-title mb-1">Athlete</p>
          <h1 className="text-2xl font-semibold">{profile.firstName} {profile.lastName}</h1>
        </div>
      </div>
      <span
        className="text-xs px-3 py-1 rounded-full font-medium"
        style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}
      >
        {profile.category || 'Cat 1 Road'}
      </span>
    </div>
  )

  const subTabs = (
    <div
      className="flex items-center gap-0.5 px-1.5 py-1.5 rounded-2xl mb-6"
      style={{ backgroundColor: '#0A1628' }}
    >
      {TABS.map(tab => (
        <button
          key={tab}
          onClick={() => setActiveTab(tab)}
          className="px-4 py-1.5 rounded-xl text-sm font-medium transition-all"
          style={{
            backgroundColor: activeTab === tab ? '#ffffff' : 'transparent',
            color:            activeTab === tab ? '#0A1628' : '#ffffff',
          }}
        >
          {tab}
        </button>
      ))}
    </div>
  )

  if (activeTab === 'Analytics') {
    return (
      <div className="max-w-6xl w-full mx-auto px-6 pt-6">
        {pageHeader}
        {subTabs}
        <AnalyticsSection embedded />
      </div>
    )
  }

  if (activeTab === 'Training & Racing Calendar') {
    // Yesterday
    const _yd = new Date(); _yd.setDate(_yd.getDate() - 1)
    const yesterdayStr = `${_yd.getFullYear()}-${String(_yd.getMonth()+1).padStart(2,'0')}-${String(_yd.getDate()).padStart(2,'0')}`
    const actYest = activityByDate[yesterdayStr] ?? []
    const yesterdayTSS  = Math.round(actYest.reduce((s, a) => s + (a.est_tss || 0), 0))
    const yesterdaySecs = actYest.reduce((s, a) => s + (a.moving_time_s || 0), 0)
    const yesterdayName = yesterdaySecs > 0 ? (actYest[0]?.name || 'Workout') : 'Rest day'
    const _yMin = Math.round(yesterdaySecs / 60)
    const yesterdayDur  = _yMin > 0 ? (_yMin >= 60 ? `${Math.floor(_yMin/60)}h ${_yMin%60}m`.replace(' 0m','') : `${_yMin}m`) : null

    // Today's recommendation — unified with Overview tab
    const rec = unifiedRec
    const recSegs = recWorkoutSegs(rec.type)
    const recSegsTotal = recSegs ? recSegs.reduce((s, x) => s + x.dur, 0) : 0
    const recBlocks = recWorkoutBlocks(rec.type)
    const recAutoTSS = estTSSFromSegs(recSegs)

    const handleAddRecToToday = () => {
      if (!recBlocks || !calendarRef.current) return
      const totalMin = recBlocks.reduce((s, b) => s + calcBlockDurationStandalone(b), 0)
      calendarRef.current.addWorkoutToToday({ type: 'bike', name: rec.type, blocks: recBlocks, totalMin, tss: recAutoTSS })
    }

    return (
      <div className="h-full flex flex-col overflow-hidden">
        {/* Header + tabs — constrained width */}
        <div className="shrink-0 max-w-6xl w-full mx-auto px-6 pt-6">
          {pageHeader}
          {subTabs}
        </div>
        {/* Season Timeline + Yesterday/Today — full width matching calendar */}
        <div className="shrink-0 px-4 pb-4">
          <div className="flex items-stretch gap-3">
            {/* Season Timeline */}
            <div className="card min-w-0" style={{ padding: '10px 14px', flex: '0 1 52%', boxShadow: '0 1px 3px rgba(15,31,28,0.07), 0 4px 14px rgba(15,31,28,0.08)' }}>
              <SeasonArc seasonData={seasonData} onEditDates={() => setShowSeasonDateModal(true)} />
            </div>
            {/* Yesterday + Today side by side */}
            <div className="card flex-1 flex items-stretch" style={{ padding: '9px 0', boxShadow: '0 1px 3px rgba(15,31,28,0.07), 0 4px 14px rgba(15,31,28,0.08)' }}>
              {/* Yesterday */}
              <div style={{ padding: '0 12px' }}>
                <p className="section-title mb-0.5">Yesterday</p>
                <p className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>{yesterdayName}</p>
                <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                  {yesterdayDur ? `${yesterdayDur} · ${yesterdayTSS} TSS` : '0 TSS'}
                </p>
              </div>
              {/* Divider */}
              <div className="self-stretch w-px shrink-0" style={{ backgroundColor: 'rgba(15,31,28,0.10)' }} />
              {/* Today */}
              <div className="flex-1 min-w-0" style={{ padding: '0 12px' }}>
                <p className="section-title mb-0.5">Today</p>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: rec.color }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>{rec.type}</span>
                  {rec.duration && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{rec.duration}</span>}
                  {recSegs && (
                    <div style={{ display: 'flex', height: 13, gap: '1px', alignItems: 'flex-end', flex: 1, minWidth: 40 }}>
                      {recSegs.map((s, i) => (
                        <div key={i} style={{ flex: s.dur / recSegsTotal, height: Math.max(s.v * 13, 1), backgroundColor: zoneColor(s.v), borderRadius: '1px 1px 0 0', minWidth: 1, opacity: 0.8 }} />
                      ))}
                    </div>
                  )}
                  {recBlocks && (
                    <button onClick={handleAddRecToToday}
                      className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>
                      Add →
                    </button>
                  )}
                </div>
                <p className="text-[10px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>{rec.rationale}</p>
                {!hasCheckedIn && (
                  <p className="text-[10px] leading-snug mt-1.5 font-medium" style={{ color: '#B45309' }}>
                    Based on yesterday&apos;s training only — log your external load on the Overview tab to personalise this.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
        {/* Calendar fills all remaining height, stretches full width */}
        <div className="flex-1 overflow-hidden px-4 pb-4">
          <WeeklyCalendar
            ref={calendarRef}
            seasonData={seasonData}
            onSetupSeason={() => setShowSeasonModal(true)}
            highlightDay={highlightDay}
            onClearHighlight={() => setHighlightDay(null)}
            activityByDate={activityByDate}
            whoopLive={whoopLive}
            athleteFtp={profile.ftp}
            readinessScore={whoopLive?.recovery ?? null}
            onAddCalendarEvent={handleAddCalendarEvent}
            onRemoveCalendarEvent={handleRemoveCalendarEvent}
            scheduleBlocks={todayBlocks}
            onActivitySelect={day => setActivityModal(day)}
            onFitUpload={handleFitUpload}
          />
        </div>
        {showSeasonDateModal && (
          <SeasonViewModal
            season={seasonData.season}
            races={seasonData.races ?? []}
            onClose={() => setShowSeasonDateModal(false)}
            onSaveDates={season => setSeasonData(prev => ({ ...prev, season }))}
            onAddRace={race => setSeasonData(prev => ({ ...prev, races: [...(prev.races ?? []), { id: Date.now(), ...race }] }))}
            onRemoveRace={id => setSeasonData(prev => ({ ...prev, races: (prev.races ?? []).filter(r => r.id !== id) }))}
            onUpdateRace={updates => setSeasonData(prev => ({ ...prev, races: (prev.races ?? []).map(r => r.id === updates.id ? { ...r, ...updates } : r) }))}
          />
        )}
        {showSeasonModal && (
          <SeasonSetupModal
            onClose={() => setShowSeasonModal(false)}
            onConfirm={data => { setSeasonData(data); setShowSeasonModal(false) }}
          />
        )}
        {activityModal && (
          <ActivityDetailModal day={activityModal} onClose={() => setActivityModal(null)} />
        )}
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-6">
      {pageHeader}
      {subTabs}
      {whoopError && (
        <div
          className="mb-4 px-4 py-3 rounded-xl text-sm flex items-center justify-between"
          style={{ backgroundColor: 'rgba(232,85,85,0.1)', color: '#E85555', border: '0.5px solid rgba(232,85,85,0.25)' }}
        >
          <span><strong>Whoop connection failed:</strong> {whoopError}</span>
          <button onClick={() => setWhoopError(null)} className="ml-4 opacity-60 hover:opacity-100">✕</button>
        </div>
      )}
      {activeTab === 'Overview' && (
        <OverviewTab
          seasonData={seasonData}
          onSetupSeason={() => setShowSeasonModal(true)}
          onDayClick={goToCalendar}
          todayBlocks={todayBlocks}
          setTodayBlocks={setTodayBlocks}
          planEvents={planEvents}
          whoopStatus={whoopStatus}
          whoopLive={whoopLive}
          onConnectWhoop={connectWhoop}
          onDisconnectWhoop={handleDisconnectWhoop}
          stress={stress} setStress={setStress}
          injury={injury} setInjury={setInjury}
          hasCheckedIn={hasCheckedIn} setHasCheckedIn={setHasCheckedIn}
          bed={bed} setBed={setBed}
          rec={unifiedRec}
          externalScore={_externalScore}
          modPenalty={_modPenalty}
          totalFreeHours={_totalFreeHours}
          windows={_windows}
          bestWindow={_windows[0] ?? { duration: 0 }}
        />
      )}
      {showSeasonModal && (
        <SeasonSetupModal
          onClose={() => setShowSeasonModal(false)}
          onConfirm={data => { setSeasonData(data); setShowSeasonModal(false) }}
        />
      )}
    </div>
  )
}

const EVENT_TYPES = ['Crit', 'Road Race', 'Time Trial', 'Gran Fondo', 'Other']
const PRIORITIES  = ['A Race', 'B Race', 'C Race']

const BR_REGIONS = ['Northeast', 'New England', 'Mid Atlantic', 'Southeast', 'South Central', 'Midwest', 'Rocky Mountain', 'Northwest', 'Southwest']

function SeasonViewModal({ season, races, onClose, onSaveDates, onAddRace, onRemoveRace, onUpdateRace }) {
  const [activeTab, setActiveTab] = useState('my_races')
  const [start, setStart] = useState(season?.start ?? '')
  const [end,   setEnd]   = useState(season?.end   ?? '')
  const [editingDates, setEditingDates] = useState(!season?.start || !season?.end)
  const canSaveDates = start && end && new Date(start) < new Date(end)

  // BikeReg browser state
  const [brSearch,      setBrSearch]      = useState('')
  const [brType,        setBrType]        = useState('All')
  const [brRegion,      setBrRegion]      = useState('All')
  const [brEvents,      setBrEvents]      = useState([])
  const [brLoading,     setBrLoading]     = useState(false)
  const [brError,       setBrError]       = useState(null)
  const [pendingAddId,  setPendingAddId]  = useState(null)
  const [pendingPri,    setPendingPri]    = useState('B Race')

  useEffect(() => {
    let cancelled = false
    setBrLoading(true)
    setBrError(null)
    const regions = brRegion === 'All' ? BR_REGIONS : [brRegion]
    Promise.all(regions.map(r =>
      fetch(`http://localhost:3001/api/bikereg/search?region=${encodeURIComponent(r)}`)
        .then(res => res.ok ? res.json() : res.json().then(b => Promise.reject(b.error || 'Failed')))
        .then(d => d.events ?? [])
    ))
      .then(results => {
        if (cancelled) return
        const seen = new Set()
        const merged = results.flat().filter(e => { if (seen.has(e.id)) return false; seen.add(e.id); return true })
        merged.sort((a, b) => a.date.localeCompare(b.date))
        setBrEvents(merged)
        setBrLoading(false)
      })
      .catch(e => { if (!cancelled) { setBrError(String(e)); setBrLoading(false) } })
    return () => { cancelled = true }
  }, [brRegion])

  // New event form state
  const [adding,    setAdding]    = useState(false)
  const [evtName,   setEvtName]   = useState('')
  const [evtDate,   setEvtDate]   = useState('')
  const [evtLoc,    setEvtLoc]    = useState('')
  const [evtType,   setEvtType]   = useState('Road Race')
  const [evtPri,    setEvtPri]    = useState('B Race')
  const canAddEvt = evtName.trim().length > 0 && evtDate.length > 0

  function handleSaveDates() {
    if (!canSaveDates) return
    onSaveDates({ start, end })
    setEditingDates(false)
  }

  function handleAddEvent() {
    if (!canAddEvt) return
    onAddRace({ name: evtName.trim(), date: evtDate, location: evtLoc.trim(), eventType: evtType, priority: evtPri })
    setEvtName(''); setEvtDate(''); setEvtLoc(''); setEvtType('Road Race'); setEvtPri('B Race')
    setAdding(false)
  }

  const sortedRaces = [...races].sort((a, b) => a.date.localeCompare(b.date))

  const addedKeys      = new Set(races.map(r => `${r.name.toLowerCase()}|${r.date}`))
  const addedRaceNames = new Set(races.map(r => r.name.toLowerCase()))
  const addedStates    = new Set(races.map(r => r.location?.split(', ').pop()).filter(s => s?.length === 2))
  const ROAD_TYPES = new Set(['Criterium', 'Road Race'])
  const rawTypes = Array.from(new Set(brEvents.map(e => e.eventType)))
  const brTypeOptions = ['All', ...Array.from(new Set(rawTypes.map(t => ROAD_TYPES.has(t) ? 'Road' : t))).sort()]
  const todayIso = localToday()

  // Suggestions for My Races tab
  const seriesSuggestions = brEvents.filter(e => {
    if (!e.date || e.date < todayIso) return false
    if (addedKeys.has(`${e.name.toLowerCase()}|${e.date}`)) return false
    return addedRaceNames.has(e.name.toLowerCase())
  }).sort((a, b) => a.date.localeCompare(b.date))

  const nearbySuggestions = brEvents.filter(e => {
    if (!e.date || e.date < todayIso) return false
    if (addedKeys.has(`${e.name.toLowerCase()}|${e.date}`)) return false
    if (addedRaceNames.has(e.name.toLowerCase())) return false
    const st = e.location?.split(', ').pop()
    return st?.length === 2 && addedStates.has(st)
  }).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5)
  const filteredBR = brEvents.filter(e => {
    if (!e.date || e.date < todayIso) return false
    const matchType   = brType === 'All' || (brType === 'Road' ? ROAD_TYPES.has(e.eventType) : e.eventType === brType)
    const q = brSearch.trim().toLowerCase()
    const matchSearch = !q || e.name.toLowerCase().includes(q) || e.location.toLowerCase().includes(q)
    return matchType && matchSearch
  }).sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10,22,40,0.55)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-md rounded-2xl relative flex flex-col overflow-hidden"
        style={{ backgroundColor: '#FFFFFF', boxShadow: '0 8px 40px rgba(15,31,28,0.16)', maxHeight: '90vh' }}>

        {/* Header */}
        <div className="px-6 pt-5 pb-0 shrink-0">
          <div className="flex items-start justify-between mb-4">
            <div>
              <p className="font-semibold text-base">Season Races</p>
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                {start && end
                  ? `${new Date(start + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${new Date(end + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                  : 'Manage your racing season'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {start && end && (
                <button onClick={() => setEditingDates(v => !v)}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-full"
                  style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)', border: 'var(--border)' }}>
                  {editingDates ? 'Cancel' : 'Edit dates'}
                </button>
              )}
              <button onClick={onClose}
                className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
                style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
            </div>
          </div>

          {/* Inline date editor */}
          {editingDates && (
            <div className="mb-4 rounded-xl p-3 space-y-3" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: 'var(--border)' }}>
              <div className="flex gap-3">
                <div className="flex-1">
                  <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Season start</p>
                  <input type="date" value={start} onChange={e => setStart(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }} />
                </div>
                <div className="flex-1">
                  <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Season end</p>
                  <input type="date" value={end} onChange={e => setEnd(e.target.value)}
                    className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                    style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }} />
                </div>
              </div>
              <button onClick={handleSaveDates}
                className="w-full py-2 rounded-full text-sm font-semibold"
                style={{ backgroundColor: canSaveDates ? '#0A1628' : 'rgba(15,31,28,0.1)', color: canSaveDates ? '#fff' : 'var(--color-text-muted)', cursor: canSaveDates ? 'pointer' : 'not-allowed' }}>
                Save dates
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="flex gap-0" style={{ borderBottom: 'var(--border)' }}>
            {[
              { key: 'my_races', label: `My Races${races.length > 0 ? ` (${races.length})` : ''}` },
              { key: 'find_races', label: 'Find Races', badge: 'BR' },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium transition-colors relative"
                style={{
                  color: activeTab === tab.key ? 'var(--color-text)' : 'var(--color-text-muted)',
                  borderBottom: activeTab === tab.key ? '2px solid #0A1628' : '2px solid transparent',
                  marginBottom: '-1px',
                }}
              >
                {tab.label}
                {tab.badge && (
                  <span className="text-[9px] font-bold px-1 py-px rounded"
                    style={{ backgroundColor: '#FF6B00', color: '#fff', letterSpacing: '0.02em' }}>
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Find Races tab — BikeReg explorer */}
        {activeTab === 'find_races' && (
          <div className="flex-1 overflow-y-auto flex flex-col">
            {/* Region + Search + filter */}
            <div className="px-4 pt-4 pb-3 shrink-0 space-y-2.5" style={{ borderBottom: 'var(--border)' }}>
              {/* Region selector */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Region</span>
                <div className="flex gap-1.5 flex-wrap flex-1">
                  {['All', ...BR_REGIONS].map(r => (
                    <button key={r} onClick={() => setBrRegion(r)}
                      className="px-2 py-0.5 rounded-full text-[10px] font-medium transition-all"
                      style={{ backgroundColor: brRegion === r ? '#0A1628' : 'rgba(15,31,28,0.06)', color: brRegion === r ? '#fff' : 'var(--color-text-muted)' }}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <input
                className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
                placeholder="Search events or locations…"
                value={brSearch} onChange={e => setBrSearch(e.target.value)}
                autoFocus
              />
              <div className="flex gap-1.5 flex-wrap">
                {brTypeOptions.map(t => (
                  <button key={t} onClick={() => setBrType(t)}
                    className="px-2.5 py-1 rounded-full text-xs font-medium transition-all"
                    style={{ backgroundColor: brType === t ? '#0A1628' : 'rgba(15,31,28,0.06)', color: brType === t ? '#fff' : 'var(--color-text)' }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Event list */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              {brLoading && (
                <div className="flex flex-col items-center py-10 gap-2">
                  <div className="w-5 h-5 rounded-full border-2 animate-spin"
                    style={{ borderColor: 'rgba(15,31,28,0.1)', borderTopColor: '#0A1628' }} />
                  <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Loading from BikeReg…</p>
                </div>
              )}
              {!brLoading && brError && (
                <div className="text-center py-8">
                  <p className="text-xs font-medium" style={{ color: '#E85555' }}>Could not load events</p>
                  <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>Make sure the API server is running</p>
                </div>
              )}
              {!brLoading && !brError && filteredBR.length === 0 && (
                <p className="text-xs text-center py-8" style={{ color: 'var(--color-text-muted)' }}>No events match your search.</p>
              )}
              {!brLoading && !brError && filteredBR.map(e => {
                const isAdded   = addedKeys.has(`${e.name.toLowerCase()}|${e.date}`)
                const isPending = pendingAddId === e.id
                const d = new Date(e.date + 'T12:00:00')
                const dateStr   = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                return (
                  <div key={e.id} className="rounded-xl px-3 py-3"
                    style={{ border: isPending ? '1px solid #0A1628' : 'var(--border)', backgroundColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(15,31,28,0.05)' }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm leading-tight truncate" style={{ color: 'var(--color-text)' }}>{e.name}</p>
                        <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>📍 {e.location}</p>
                      </div>
                      {isAdded ? (
                        <span className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold"
                          style={{ backgroundColor: 'rgba(0,200,150,0.1)', color: '#00C896' }}>✓ Added</span>
                      ) : isPending ? (
                        <button onClick={() => setPendingAddId(null)}
                          className="shrink-0 text-xs"
                          style={{ color: 'var(--color-text-muted)' }}>Cancel</button>
                      ) : (
                        <button onClick={() => { setPendingAddId(e.id); setPendingPri('B Race') }}
                          className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold"
                          style={{ backgroundColor: '#0A1628', color: '#fff' }}>+ Add</button>
                      )}
                    </div>

                    {/* Priority picker — shown when pending */}
                    {isPending && (
                      <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
                        <p className="text-[11px] mb-2" style={{ color: 'var(--color-text-muted)' }}>Priority for your season</p>
                        <div className="flex gap-1.5 mb-3">
                          {PRIORITIES.map(p => {
                            const pc = p === 'A Race' ? '#FF2D78' : p === 'B Race' ? '#F5A623' : '#637068'
                            const active = pendingPri === p
                            return (
                              <button key={p} onClick={() => setPendingPri(p)}
                                className="flex-1 py-1.5 rounded-full text-xs font-semibold transition-all"
                                style={{ backgroundColor: active ? pc : 'rgba(15,31,28,0.06)', color: active ? '#fff' : 'var(--color-text)' }}>
                                {p}
                              </button>
                            )
                          })}
                        </div>
                        <button onClick={() => {
                          onAddRace({ name: e.name, date: e.date, location: e.location, eventType: e.eventType, priority: pendingPri, url: e.url, registered: false })
                          setPendingAddId(null)
                          setActiveTab('my_races')
                        }}
                          className="w-full py-2 rounded-full text-sm font-semibold"
                          style={{ backgroundColor: '#0A1628', color: '#fff' }}>
                          Add to My Races
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 flex-wrap mt-2">
                      <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{dateStr}</span>
                      <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                      <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{e.eventType}</span>
                      {e.isSeries && (
                        <>
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                          <span className="text-[9px] font-semibold px-1.5 py-px rounded"
                            style={{ backgroundColor: 'rgba(99,112,104,0.1)', color: 'var(--color-text-muted)', letterSpacing: '0.03em' }}>
                            SERIES
                          </span>
                        </>
                      )}
                      {e.url && (
                        <>
                          <span style={{ color: 'var(--color-text-muted)', fontSize: 10 }}>·</span>
                          <a href={e.url} target="_blank" rel="noopener noreferrer"
                            className="text-[10px] font-medium" style={{ color: '#FF6B00' }}>bikereg.com →</a>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* My Races tab */}
        {activeTab === 'my_races' && <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

          {/* Events list */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="section-title">Events &amp; Races</p>
              <div className="flex items-center gap-2">
                {!adding && (
                  <button onClick={() => setAdding(true)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ backgroundColor: 'rgba(255,45,120,0.08)', color: '#FF2D78' }}>
                    + Add manually
                  </button>
                )}
              </div>
            </div>

            {sortedRaces.length === 0 && !adding && (
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>No events yet. Add your first race above.</p>
            )}

            <div className="space-y-3">
              {sortedRaces.map(r => {
                const priColor = r.priority === 'A Race' ? '#FF2D78' : r.priority === 'B Race' ? '#F5A623' : '#637068'
                const priBg    = r.priority === 'A Race' ? 'rgba(255,45,120,0.08)' : r.priority === 'B Race' ? 'rgba(245,166,35,0.10)' : 'rgba(99,112,104,0.08)'
                const d        = new Date(r.date + 'T12:00:00')
                const today    = new Date(localToday())
                const days     = Math.ceil((d - today) / 86400000)
                const dateLabel = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
                const countdown = days < 0 ? { text: 'Past', color: 'var(--color-text-muted)' }
                  : days === 0 ? { text: 'Today', color: '#FF2D78' }
                  : days <= 14 ? { text: `${days}d away`, color: '#E85555' }
                  : days <= 60 ? { text: `${days}d away`, color: '#F5A623' }
                  : { text: `${days}d away`, color: 'var(--color-text-muted)' }
                return (
                  <div key={r.id} className="rounded-2xl overflow-hidden"
                    style={{ border: 'var(--border)', backgroundColor: '#FFFFFF', boxShadow: '0 2px 8px rgba(15,31,28,0.08), 0 1px 3px rgba(15,31,28,0.06)' }}>
                    <div className="px-4 py-3">
                      {/* Name row */}
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <p className="font-semibold text-sm leading-tight" style={{ color: 'var(--color-text)' }}>{r.name}</p>
                        <button onClick={() => onRemoveRace(r.id)}
                          className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 text-xs mt-0.5"
                          style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
                      </div>
                      {/* Chips row */}
                      <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: priBg, color: priColor }}>
                          {r.priority ?? 'Unrated'}
                        </span>
                        {r.eventType && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>
                            {r.eventType}
                          </span>
                        )}
                        {r.location && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>
                            📍 {r.location}
                          </span>
                        )}
                        {/* Registration status badge */}
                        {r.registered ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'rgba(0,200,150,0.08)', color: '#00C896', border: '1px solid rgba(0,200,150,0.2)' }}>
                            ✓ Registered
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'rgba(245,158,11,0.1)', color: '#D97706', border: '1px solid rgba(245,158,11,0.25)' }}>
                            ⚠ Not Registered
                          </span>
                        )}
                      </div>
                      {/* Date + countdown */}
                      <div className="flex items-center justify-between mb-2.5">
                        <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{dateLabel}</span>
                        <span className="data-value text-[11px] font-semibold" style={{ color: countdown.color }}>{countdown.text}</span>
                      </div>
                      {/* Registration action row */}
                      <div className="flex items-center justify-between pt-2.5" style={{ borderTop: 'var(--border)' }}>
                        <button
                          onClick={() => onUpdateRace({ id: r.id, registered: !r.registered })}
                          className="flex items-center gap-1.5 text-[11px] font-medium rounded-full px-2.5 py-1 transition-all"
                          style={{
                            backgroundColor: r.registered ? 'rgba(0,200,150,0.08)' : 'rgba(245,158,11,0.08)',
                            color: r.registered ? '#00C896' : '#D97706',
                          }}>
                          <span>{r.registered ? '✓ Mark unregistered' : '○ Mark as registered'}</span>
                        </button>
                        {r.url && !r.registered && (
                          <a href={r.url} target="_blank" rel="noopener noreferrer"
                            className="text-[11px] font-semibold"
                            style={{ color: '#FF6B00' }}>
                            Register on BikeReg →
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Suggested section */}
            {(seriesSuggestions.length > 0 || nearbySuggestions.length > 0) && (
              <div className="mt-5 pt-4" style={{ borderTop: 'var(--border)' }}>
                <p className="section-title mb-3">Suggested</p>
                <div className="space-y-2">
                  {[
                    ...seriesSuggestions.map(e => ({ ...e, _hint: 'series' })),
                    ...nearbySuggestions.map(e => ({ ...e, _hint: 'nearby' })),
                  ].map(e => {
                    const isPending = pendingAddId === e.id
                    const d = new Date(e.date + 'T12:00:00')
                    const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                    const inheritedPri = races.find(r => r.name.toLowerCase() === e.name.toLowerCase())?.priority ?? 'B Race'
                    return (
                      <div key={e.id} className="rounded-xl px-3 py-2.5"
                        style={{ border: isPending ? '1px solid #0A1628' : 'var(--border)', backgroundColor: '#FFFFFF', boxShadow: '0 1px 4px rgba(15,31,28,0.05)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-semibold px-1.5 py-px rounded"
                                style={{ backgroundColor: e._hint === 'series' ? 'rgba(0,200,150,0.08)' : 'rgba(99,112,104,0.08)', color: e._hint === 'series' ? '#00C896' : 'var(--color-text-muted)', letterSpacing: '0.03em' }}>
                                {e._hint === 'series' ? 'SERIES' : 'NEARBY'}
                              </span>
                              <span className="font-semibold text-[11px] truncate" style={{ color: 'var(--color-text)' }}>{e.name}</span>
                            </div>
                            <p className="text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                              {dateStr} · {e.location}
                            </p>
                          </div>
                          {isPending ? (
                            <button onClick={() => setPendingAddId(null)} className="shrink-0 text-xs" style={{ color: 'var(--color-text-muted)' }}>Cancel</button>
                          ) : (
                            <button onClick={() => { setPendingAddId(e.id); setPendingPri(inheritedPri) }}
                              className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold"
                              style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>+ Add</button>
                          )}
                        </div>
                        {isPending && (
                          <div className="mt-2.5 pt-2.5" style={{ borderTop: 'var(--border)' }}>
                            <div className="flex gap-1.5 mb-2">
                              {PRIORITIES.map(p => {
                                const pc = p === 'A Race' ? '#FF2D78' : p === 'B Race' ? '#F5A623' : '#637068'
                                const active = pendingPri === p
                                return (
                                  <button key={p} onClick={() => setPendingPri(p)}
                                    className="flex-1 py-1 rounded-full text-[11px] font-semibold transition-all"
                                    style={{ backgroundColor: active ? pc : 'rgba(15,31,28,0.06)', color: active ? '#fff' : 'var(--color-text)' }}>
                                    {p}
                                  </button>
                                )
                              })}
                            </div>
                            <button onClick={() => {
                              onAddRace({ name: e.name, date: e.date, location: e.location, eventType: e.eventType, priority: pendingPri, url: e.url, registered: false })
                              setPendingAddId(null)
                            }}
                              className="w-full py-1.5 rounded-full text-[11px] font-semibold"
                              style={{ backgroundColor: '#0A1628', color: '#fff' }}>
                              Add to My Races
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Inline add form */}
            {adding && (
              <div className="mt-3 rounded-xl p-4 space-y-3" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: 'var(--border)' }}>
                <p className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>New event</p>
                <input
                  className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                  placeholder="Event name (e.g. Tour of Somerville)"
                  value={evtName} onChange={e => setEvtName(e.target.value)}
                  autoFocus
                />
                <div className="flex gap-2">
                  <div className="flex-1">
                    <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Date</p>
                    <input type="date" value={evtDate} onChange={e => setEvtDate(e.target.value)}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }} />
                  </div>
                  <div className="flex-1">
                    <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Location</p>
                    <input
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none"
                      style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                      placeholder="City, State"
                      value={evtLoc} onChange={e => setEvtLoc(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <p className="text-[11px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>Type</p>
                  <div className="flex gap-1.5 flex-wrap">
                    {EVENT_TYPES.map(t => (
                      <button key={t} onClick={() => setEvtType(t)}
                        className="px-2.5 py-1 rounded-full text-xs font-medium transition-all"
                        style={{ backgroundColor: evtType === t ? '#0A1628' : 'rgba(15,31,28,0.06)', color: evtType === t ? '#fff' : 'var(--color-text)' }}>
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[11px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>Priority</p>
                  <div className="flex gap-1.5">
                    {PRIORITIES.map(p => (
                      <button key={p} onClick={() => setEvtPri(p)}
                        className="flex-1 py-1.5 rounded-full text-xs font-semibold transition-all"
                        style={{ backgroundColor: evtPri === p ? '#FF2D78' : 'rgba(15,31,28,0.06)', color: evtPri === p ? '#fff' : 'var(--color-text)' }}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2 pt-1">
                  <button onClick={() => setAdding(false)}
                    className="flex-1 py-2 rounded-full text-sm font-medium"
                    style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
                  <button onClick={handleAddEvent}
                    className="flex-1 py-2 rounded-full text-sm font-semibold"
                    style={{ backgroundColor: '#FF2D78', color: '#fff', opacity: canAddEvt ? 1 : 0.4, cursor: canAddEvt ? 'pointer' : 'not-allowed' }}>
                    Add event
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>}

        {/* Footer — only on My Races tab */}
        {activeTab === 'my_races' && (
          <div className="px-6 py-4 shrink-0" style={{ borderTop: 'var(--border)' }}>
            <button onClick={onClose}
              className="w-full py-2.5 rounded-full text-sm font-semibold"
              style={{ backgroundColor: '#0A1628', color: '#fff' }}>
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function readinessColor(score) {
  if (score >= 75) return { stroke: '#00C896', text: '#00A87E', bg: 'rgba(0,200,150,0.08)' }
  if (score >= 50) return { stroke: '#F5A623', text: '#B87000', bg: 'rgba(245,166,35,0.08)' }
  return               { stroke: '#E85555', text: '#C94444', bg: 'rgba(232,85,85,0.08)' }
}

// Matches Whoop's own green/yellow/red thresholds
function whoopRecoveryColor(score) {
  if (score >= 67) return { bg: 'rgba(0,200,150,0.18)',  text: '#00C896' }
  if (score >= 34) return { bg: 'rgba(245,166,35,0.18)', text: '#F5A623' }
  return                  { bg: 'rgba(232,85,85,0.18)',  text: '#E85555' }
}

function readinessLabel(score) {
  if (score >= 85) return 'Primed to train'
  if (score >= 75) return 'Good to train'
  if (score >= 60) return 'Train with care'
  if (score >= 45) return 'Take it easy today'
  return 'Rest recommended'
}

// External load modifier penalties (subtracted from time-availability score)
const STRESS_PENALTY  = { none: 0, mild: 10, moderate: 25, severe: 45 }
const INJURY_PENALTY  = { none: 0, minor: 15, major: 45 }

// ─── Time helpers ────────────────────────────────────────────────────────────

function toDec(timeStr) {
  const [h, m] = timeStr.split(':').map(Number)
  return h + m / 60
}

function toLabel(dec) {
  const h24 = Math.floor(dec)
  const m   = Math.round((dec - h24) * 60)
  const ampm = h24 >= 12 ? 'pm' : 'am'
  const h12  = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(m).padStart(2, '0')}${ampm}`
}

function toHHMM(dec) {
  const h = Math.floor(dec)
  const m = Math.round((dec - h) * 60)
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function gapsFromBlocks(wake, bed, blocks) {
  const wD = toDec(wake)
  const bD = toDec(bed)
  const busy = blocks
    .map(b => ({ start: toDec(b.start), end: toDec(b.end) }))
    .filter(b => b.end > b.start)
    .sort((a, z) => a.start - z.start)

  const windows = []
  let cur = wD
  for (const block of busy) {
    if (block.start > cur + 0.25) {
      windows.push({ start: cur, end: block.start, duration: Math.round((block.start - cur) * 2) / 2 })
    }
    cur = Math.max(cur, block.end)
  }
  if (bD > cur + 0.25) {
    windows.push({ start: cur, end: bD, duration: Math.round((bD - cur) * 2) / 2 })
  }
  return windows.sort((a, b) => b.duration - a.duration) // largest first
}

// Training recommendation based on best available window + readiness
// Waking-day timeline bar using unified blocks array
function buildSegs(wake, bed, blocks, windows) {
  const BLOCK_COLOR = { work: 'rgba(15,31,28,0.28)', school: 'rgba(15,31,28,0.28)', social: 'rgba(15,31,28,0.28)', family: 'rgba(15,31,28,0.28)', other: 'rgba(15,31,28,0.28)' }
  const BLOCK_LABEL = { work: 'Work', school: 'School', social: 'Social', family: 'Family', other: 'Other' }
  const wD = toDec(wake), bD = toDec(bed), span = bD - wD
  // Clamp blocks to the waking day — skip anything starting after bed, trim anything ending past bed
  const clampedBlocks = blocks
    .filter(b => toDec(b.start) < bD && toDec(b.end) > wD)
    .map(b => ({ ...b, start: toHHMM(Math.max(toDec(b.start), wD)), end: toHHMM(Math.min(toDec(b.end), bD)) }))
  const raw = [
    ...clampedBlocks.map(b => ({
      start: toDec(b.start), end: toDec(b.end),
      color: BLOCK_COLOR[b.type] ?? 'rgba(15,31,28,0.20)',
      label: b.label || BLOCK_LABEL[b.type] || 'Block',
      kind: 'block',
    })),
    ...windows.map(w => ({
      start: w.start, end: w.end,
      color: '#00C896',
      label: `${w.duration}h`,
      kind: 'gap',
    })),
  ].sort((a, b) => a.start - b.start)
  const segs = []
  let cur = wD
  for (const block of raw) {
    if (block.start > cur) segs.push({ start: cur, end: block.start, color: 'rgba(15,31,28,0.07)', label: null, kind: 'filler' })
    segs.push(block)
    cur = Math.max(cur, block.end)
  }
  if (cur < bD) segs.push({ start: cur, end: bD, color: 'rgba(15,31,28,0.07)', label: null, kind: 'filler' })
  return { segs, span }
}

function MiniTimeline({ wake, bed, blocks, windows, dark = false }) {
  const wD = toDec(wake), bD = toDec(bed)
  const { segs: rawSegs, span } = buildSegs(wake, bed, blocks, windows)

  // On dark backgrounds swap the near-black committed/filler colors to white-tinted
  const segs = dark ? rawSegs.map(s => ({
    ...s,
    color: s.kind === 'gap'    ? s.color                      // keep green
         : s.kind === 'block'  ? 'rgba(255,255,255,0.22)'     // visible on dark
         :                       'rgba(255,255,255,0.07)',     // filler
  })) : rawSegs

  const labelSegs = segs.filter(s => s.kind === 'gap' && s.label)
  const [hoveredIdx, setHoveredIdx] = useState(null)

  const labelColor     = dark ? 'rgba(255,255,255,0.90)' : '#004d35'
  const subLabelColor  = dark ? 'rgba(255,255,255,0.60)' : '#006644'
  const timeLabelColor = dark ? 'rgba(255,255,255,0.90)' : 'rgba(15,31,28,0.45)'

  return (
    <div className="flex-1 flex flex-col gap-1">
      {/* Outer wrapper: relative but NO overflow-hidden so tooltip can escape upward */}
      <div className="relative" style={{ height: 36 }}>

        {/* Layer 1 — colored segments, clipped to rounded bar shape */}
        <div className="absolute inset-0 rounded-xl overflow-hidden flex gap-px">
          {segs.map((s, i) => (
            <div key={i} style={{ flex: Math.max((s.end - s.start) / span, 0.01), backgroundColor: s.color, transition: 'flex 0.3s ease' }} />
          ))}
        </div>

        {/* Layer 2 — gap labels, overflow visible so narrow segments still show full text */}
        <div className="absolute inset-0 pointer-events-none" style={{ overflow: 'visible' }}>
          {labelSegs.map((s, i) => {
            const centerPct = ((s.start + s.end) / 2 - wD) / span * 100
            return (
              <div key={i} className="absolute flex flex-col"
                style={{ left: `${centerPct}%`, top: '50%', transform: 'translate(-50%, -50%)', alignItems: 'center' }}>
                <span className="data-value font-semibold leading-none" style={{ fontSize: 9, whiteSpace: 'nowrap', color: labelColor }}>{s.label}</span>
                <span className="leading-none mt-0.5" style={{ fontSize: 8, color: subLabelColor, opacity: 0.75 }}>free</span>
              </div>
            )
          })}
        </div>

        {/* Layer 3 — hover zones + tooltip, NOT clipped so tooltip floats above bar */}
        <div className="absolute inset-0 flex rounded-xl" style={{ cursor: 'default' }}>
          {segs.map((s, i) => {
            const hrs = Math.round((s.end - s.start) * 10) / 10
            const show = hoveredIdx === i && s.kind !== 'filler'
            return (
              <div key={i} className="relative"
                style={{ flex: Math.max((s.end - s.start) / span, 0.01) }}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {show && (
                  <div className="absolute pointer-events-none"
                    style={{ bottom: 'calc(100% + 5px)', left: '50%', transform: 'translateX(-50%)', zIndex: 10 }}>
                    <div className="data-value px-1.5 py-0.5 rounded-md font-semibold"
                      style={{ fontSize: 10, whiteSpace: 'nowrap', backgroundColor: '#0A1628', color: '#fff' }}>
                      {hrs}h
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

      </div>
      <div className="flex justify-between">
        <span className="data-value text-[9px]" style={{ color: timeLabelColor }}>{toLabel(wD)}</span>
        <span className="data-value text-[9px]" style={{ color: timeLabelColor }}>{toLabel(bD)}</span>
      </div>
    </div>
  )
}

// Custom time picker — 20-minute increments, no native clock UI
const TIME_OPTIONS = (() => {
  const opts = []
  for (let h = 4; h < 24; h++) {
    for (let m = 0; m < 60; m += 30) {
      opts.push(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`)
    }
  }
  return opts
})()

function fmtTime(v) {
  if (!v) return '—'
  const [h, m] = v.split(':').map(Number)
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${ampm}`
}

function TimeInput({ value, onChange }) {
  const [open, setOpen]   = useState(false)
  const wrapRef           = useRef(null)
  const selRef            = useRef(null)

  useEffect(() => {
    if (!open) return
    selRef.current?.scrollIntoView({ block: 'center' })
    function handler(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={wrapRef} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="data-value text-xs rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 transition-colors"
        style={{
          border: open ? '0.5px solid var(--color-accent)' : 'var(--border)',
          backgroundColor: '#FFFFFF',
          color: value ? 'var(--color-text)' : 'var(--color-text-muted)',
          minWidth: 88,
        }}
      >
        <span className="flex-1 text-left">{value ? fmtTime(value) : 'Pick time'}</span>
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none" style={{ opacity: 0.35, flexShrink: 0 }}>
          <path d="M1 3L4 6L7 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>
      {open && (
        <div
          className="absolute z-50 overflow-y-auto rounded-xl py-1 mt-1"
          style={{
            top: '100%', left: 0,
            backgroundColor: '#FFFFFF',
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            border: 'var(--border)',
            maxHeight: 192,
            minWidth: 110,
          }}
        >
          {TIME_OPTIONS.map(opt => {
            const selected = opt === value
            return (
              <button
                key={opt}
                ref={selected ? selRef : undefined}
                onClick={() => { onChange(opt); setOpen(false) }}
                className="w-full text-left px-3 py-1.5 data-value text-xs transition-colors"
                style={{
                  backgroundColor: selected ? 'rgba(0,200,150,0.08)' : 'transparent',
                  color: selected ? '#00A87E' : 'var(--color-text)',
                  fontWeight: selected ? 600 : 400,
                }}
              >
                {fmtTime(opt)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

const BLOCK_DEFAULTS = { type: 'work', label: '', start: '08:00', end: '17:00', recurring: false }

function ModifierRow({ label, options, value, onChange }) {
  function optStyle(opt) {
    const active = value === opt.value
    if (!active) return { backgroundColor: 'transparent', color: 'var(--color-text-muted)', border: '0.5px solid transparent' }
    if (opt.value === 'none') return { backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E', border: '0.5px solid rgba(0,200,150,0.25)' }
    if (opt.value === 'mild' || opt.value === 'light' || opt.value === 'minor')
      return { backgroundColor: 'rgba(245,166,35,0.12)', color: '#B87000', border: '0.5px solid rgba(245,166,35,0.30)' }
    return { backgroundColor: 'rgba(232,85,85,0.12)', color: '#C94444', border: '0.5px solid rgba(232,85,85,0.25)' }
  }
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] w-14 shrink-0" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <div className="flex items-center gap-1">
        {options.map(opt => (
          <button key={opt.value} onClick={() => onChange(opt.value)}
            className="text-[11px] px-2 py-0.5 rounded-full transition-colors"
            style={{ fontWeight: value === opt.value ? 600 : 400, ...optStyle(opt) }}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function mergeWhoopData(live) {
  if (!live) return null
  return {
    syncedAt:  live.syncedAt ?? null,
    wakeTime:  live.wakeTime ?? null,
    recovery:  live.recovery ?? null,
    hrv:       { value: live.hrv  ?? null, trend: live.hrvTrend   ?? 'flat' },
    sleep:     { value: live.sleep ?? null, trend: live.sleepTrend ?? 'flat' },
    restingHR: { value: live.rhr  ?? null, trend: live.rhrTrend   ?? 'flat' },
  }
}

function DailyReadiness({
  blocks, setBlocks, planEvents = [],
  whoopStatus, whoopLive, onConnectWhoop, onDisconnectWhoop,
  stress, setStress, injury, setInjury, hasCheckedIn, setHasCheckedIn, bed, setBed,
  rec, externalScore, modPenalty, totalFreeHours, windows, bestWindow,
}) {
  const whoopConnected = whoopStatus?.connected && whoopLive != null
  const whoop = mergeWhoopData(whoopLive)  // null when not connected

  const [planDate] = useState(localToday())
  const planDateObj = new Date(planDate + 'T12:00:00')
  const dayName = planDateObj.toLocaleDateString('en-US', { weekday: 'long' })
  const dateStr = planDateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

  // Wake is auto-set from Whoop — read-only; falls back to a sensible default when not connected
  const wake = (whoopConnected && whoop?.wakeTime) ? whoop.wakeTime : '06:00'
  const effectiveBed = bed ?? '22:00'

  const [addForm,          setAddForm]          = useState({ ...BLOCK_DEFAULTS })
  const [showAddForm,      setShowAddForm]      = useState(false)
  const [editingId,        setEditingId]        = useState(null)
  const [editForm,         setEditForm]         = useState({})
  const [dismissedPresets, setDismissedPresets] = useState(new Set())

  const extScoreColor = readinessColor(externalScore)

  // Blended readiness for the ring — only shown after user logs their day
  const whoopRecovery = whoopConnected ? whoop?.recovery : null
  const readiness = hasCheckedIn
    ? (whoopRecovery != null
        ? Math.round((whoopRecovery + externalScore) / 2)
        : externalScore)
    : null
  const c = readiness !== null
    ? readinessColor(readiness)
    : { stroke: 'rgba(255,255,255,0.18)', text: 'rgba(255,255,255,0.18)', bg: 'rgba(255,255,255,0.05)' }

  const BLOCK_COLOR = { work: '#1B6FD8', school: '#A78BFA', social: '#F5A623', family: '#E86D2E', other: '#94A3B8' }
  const BLOCK_LABEL = { work: 'Work', school: 'School', social: 'Social', family: 'Family', other: 'Other' }
  const TAG_OPTIONS = ['work', 'school', 'social', 'family', 'other']

  // All names already "claimed" — blocks added today + built-in preset names + saved preset names
  const takenLabels = new Set(blocks.map(b => b.label.toLowerCase()))

  return (
    <>
    <p className="text-base font-bold mb-3" style={{ color: '#0A1628' }}>
      {dayName}, {dateStr}
    </p>
    <div className="card overflow-hidden">

      {/* ── Dark hero header ── */}
      <div style={{ backgroundColor: '#0A1628' }}>
        <div className="px-5 pt-4 pb-4">
          <div className="flex items-stretch">

            {/* ── Left — Training Readiness ring ── */}
            <div className="flex flex-col items-center justify-center pr-6 py-1">
              <p className="text-[9px] uppercase tracking-widest font-semibold mb-3"
                style={{ color: '#ffffff' }}>Today&apos;s Training Readiness</p>
              <div className="relative" style={{ width: 148, height: 148 }}>
                <svg width="148" height="148" style={{ transform: 'rotate(-90deg)' }}>
                  {/* Track */}
                  <circle cx="74" cy="74" r="60" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="11" />
                  {/* Whoop base arc — only when connected with real data */}
                  {whoopConnected && whoopRecovery != null && (
                    <circle cx="74" cy="74" r="60" fill="none"
                      stroke="rgba(0,200,150,0.25)" strokeWidth="11" strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 60 * whoopRecovery / 100} ${2 * Math.PI * 60}`}
                      style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                    />
                  )}
                  {/* Combined readiness arc */}
                  <circle cx="74" cy="74" r="60" fill="none"
                    stroke={c.stroke} strokeWidth="11" strokeLinecap="round"
                    strokeDasharray={`${2 * Math.PI * 60 * (readiness ?? 0) / 100} ${2 * Math.PI * 60}`}
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="data-value font-bold" style={{ fontSize: 46, lineHeight: 1, color: c.text }}>
                    {readiness !== null ? readiness : '—'}
                  </span>
                  {readiness !== null ? (
                    <p className="text-[10px] font-semibold mt-1 text-center px-2 leading-tight" style={{ color: c.text }}>
                      {readinessLabel(readiness)}
                    </p>
                  ) : (
                    <p className="text-[9px] text-center px-4 mt-1 leading-snug" style={{ color: 'rgba(255,255,255,0.70)' }}>
                      Log load<br />to unlock
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 mt-3">
                <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.80)' }}>Internal Health</span>
                <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.50)' }}>+</span>
                <span className="text-[10px]" style={{ color: 'rgba(255,255,255,0.80)' }}>External Load</span>
              </div>
            </div>

            {/* Vertical divider */}
            <div style={{ width: '1px', backgroundColor: 'rgba(255,255,255,0.12)', flexShrink: 0, alignSelf: 'stretch' }} />

            {/* ── Right column: Internal Health + External Load side by side, My Day below ── */}
            <div className="flex-1 flex flex-col pl-6">

              {/* Top row: Internal Health | divider | External Load */}
              <div className="flex items-start gap-0 flex-1">

                {/* Internal Health */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center justify-between">
                    <p className="data-value text-[9px] uppercase tracking-widest font-semibold"
                      style={{ color: '#ffffff' }}>Internal Health</p>
                    {whoopStatus?.connected ? (
                      <button onClick={onDisconnectWhoop}
                        className="text-[9px] font-medium px-1.5 py-0.5 rounded"
                        style={{ color: 'rgba(255,255,255,0.70)', backgroundColor: 'rgba(255,255,255,0.10)' }}>
                        Whoop ✓
                      </button>
                    ) : (
                      <button onClick={onConnectWhoop}
                        className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                        style={{ color: '#00C896', backgroundColor: 'rgba(0,200,150,0.12)' }}>
                        Connect Whoop
                      </button>
                    )}
                  </div>
                  {whoopConnected && whoopRecovery != null && (
                    <div className="flex items-baseline gap-2">
                      <span className="data-value text-[9px] uppercase tracking-wider"
                        style={{ color: '#ffffff' }}>Recovery Score</span>
                      <span className="data-value text-base font-bold leading-none"
                        style={(() => { const c = whoopRecoveryColor(whoopRecovery); return { color: c.text } })()}>
                        {whoopRecovery}
                      </span>
                    </div>
                  )}
                  {whoopConnected && whoop ? (
                    <div className="flex items-start gap-5">
                      {[
                        { label: 'HRV',   val: whoop.hrv.value,      unit: 'ms',  trend: whoop.hrv.trend,      inverted: false },
                        { label: 'Sleep', val: whoop.sleep.value,     unit: 'h',   trend: whoop.sleep.trend,    inverted: false },
                        { label: 'RHR',   val: whoop.restingHR.value, unit: 'bpm', trend: whoop.restingHR.trend, inverted: true  },
                      ].map(m => {
                        const isPositive = m.inverted ? m.trend === 'down' : m.trend !== 'down'
                        const col = m.val != null ? (m.trend === 'flat' ? '#ffffff' : isPositive ? '#00C896' : '#E85555') : 'rgba(255,255,255,0.35)'
                        const arrow = m.trend === 'up' ? '↑' : m.trend === 'down' ? '↓' : '→'
                        return (
                          <div key={m.label}>
                            <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                              style={{ color: '#ffffff' }}>{m.label}</p>
                            <p className="data-value font-bold" style={{ fontSize: 18, lineHeight: 1, color: col }}>
                              {m.val != null ? m.val : '—'}<span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgba(255,255,255,0.70)' }}>{m.val != null ? m.unit : ''}</span>
                            </p>
                            {m.val != null && <p className="data-value text-[10px] mt-0.5" style={{ color: col }}>{arrow}</p>}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-[10px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.45)', maxWidth: 160 }}>
                      Connect Whoop to see HRV, sleep &amp; resting HR
                    </p>
                  )}
                </div>

                {/* Inner vertical divider */}
                <div style={{ width: '1px', alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.10)', flexShrink: 0, marginLeft: 20, marginRight: 20 }} />

                {/* External Load */}
                <div className="flex flex-col gap-2 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="data-value text-[9px] uppercase tracking-widest font-semibold"
                      style={{ color: '#ffffff' }}>External Load</p>
                    <span className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: hasCheckedIn ? '#00C896' : 'rgba(255,255,255,0.18)' }} />
                    <span className="data-value text-[9px]"
                      style={{ color: hasCheckedIn ? '#00C896' : 'rgba(255,255,255,0.25)' }}>
                      {hasCheckedIn ? 'Day logged' : 'Log below ↓'}
                    </span>
                  </div>
                  <div className="flex items-start gap-5">
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: '#ffffff' }}>Commitments</p>
                      <p className="data-value font-bold" style={{ fontSize: 18, lineHeight: 1, color: blocks.length > 3 ? '#F5A623' : 'rgba(255,255,255,0.75)' }}>
                        {blocks.length}<span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgba(255,255,255,0.70)' }}>{blocks.length === 1 ? 'blk' : 'blks'}</span>
                      </p>
                    </div>
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: '#ffffff' }}>Free Time</p>
                      <p className="data-value font-bold"
                        style={{ fontSize: 18, lineHeight: 1, color: totalFreeHours >= 4 ? '#00C896' : totalFreeHours >= 2 ? '#F5A623' : '#E85555' }}>
                        {totalFreeHours.toFixed(1)}<span className="font-normal ml-0.5" style={{ fontSize: 9, color: 'rgba(255,255,255,0.70)' }}>h</span>
                      </p>
                    </div>
                    <div>
                      <p className="data-value text-[9px] uppercase tracking-wider mb-1"
                        style={{ color: '#ffffff' }}>Modifiers</p>
                      {modPenalty > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          {stress !== 'none' && <span className="data-value text-[10px] font-semibold capitalize" style={{ color: '#F5A623' }}>{stress} stress</span>}
                          {injury !== 'none' && <span className="data-value text-[10px] font-semibold capitalize" style={{ color: '#F5A623' }}>{injury} injury</span>}
                        </div>
                      ) : (
                        <p className="data-value text-[10px]" style={{ color: 'rgba(255,255,255,0.70)' }}>None</p>
                      )}
                    </div>
                  </div>
                </div>

              </div>

              {/* Horizontal divider */}
              <div style={{ height: '1px', backgroundColor: 'rgba(255,255,255,0.10)', flexShrink: 0, marginTop: 16, marginBottom: 16 }} />

              {/* My Day — timeline anchored at bottom */}
              <div className="flex items-center gap-4">
                <p className="data-value text-[9px] uppercase tracking-widest font-semibold shrink-0"
                  style={{ color: '#ffffff' }}>My Day</p>
                <MiniTimeline wake={wake} bed={effectiveBed} blocks={blocks} windows={windows} dark={true} />
                <div className="flex items-baseline gap-0.5 shrink-0">
                  <span className="data-value text-2xl font-bold leading-none" style={{ color: extScoreColor.text }}>
                    {externalScore}
                  </span>
                  <span className="text-[10px] ml-1" style={{ color: 'rgba(255,255,255,0.70)' }}>/ 100</span>
                </div>
              </div>

            </div>

          </div>
        </div>
      </div>

      {/* ── My Day body ── */}
      <div style={{ borderBottom: 'var(--border)' }}>
        <div className="px-4 py-4 space-y-3">

          {/* ── Step 1: Bedtime ── */}
          <div className="card" style={{ padding: '14px 18px', boxShadow: '0 1px 3px rgba(15,31,28,0.07), 0 4px 14px rgba(15,31,28,0.08)' }}>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>1</span>
              <p className="section-title font-semibold" style={{ color: 'var(--color-header)' }}>Expected bedtime</p>
            </div>
            <div className="pl-7 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] w-14 shrink-0" style={{ color: 'var(--color-text-muted)' }}>Bedtime</span>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg shrink-0"
                  style={{ backgroundColor: 'rgba(0,200,150,0.05)', border: '0.5px solid rgba(0,200,150,0.15)' }}>
                  <span className="text-[10px]" style={{ color: '#00A87E' }}>⌚ Wake</span>
                  <span className="data-value text-xs font-semibold" style={{ color: '#00C896' }}>{toLabel(toDec(wake))}</span>
                </div>
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>→</span>
                <TimeInput value={bed} onChange={setBed} />
                {bed
                  ? <span className="data-value text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      {Math.round((toDec(bed) - toDec(wake)) * 10) / 10}h day
                    </span>
                  : <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                      Select your target bedtime
                    </span>
                }
              </div>
            </div>
          </div>

          {/* ── Step 2: Schedule ── */}
          <div className="card" style={{ padding: '14px 18px', boxShadow: '0 1px 3px rgba(15,31,28,0.07), 0 4px 14px rgba(15,31,28,0.08)' }}>
            <div className="flex items-center gap-2.5 mb-4">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>2</span>
              <p className="section-title font-semibold" style={{ color: 'var(--color-header)' }}>Set your schedule</p>
            </div>

            <div className="pl-7 space-y-2">

              {/* Prompt + preset chips */}
              {(() => {
                const decToHHMM = dec => {
                  const h = Math.floor(dec), m = Math.round((dec - h) * 60)
                  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`
                }
                const workBlock  = blocks.find(b => b.type === 'work')
                const workStart  = workBlock?.start ?? '09:00'
                const preWorkDec = Math.max(0, toDec(workStart) - 2)
                const windDownDec = bed ? Math.max(0, toDec(bed) - 2) : null

                const PRESETS = [
                  {
                    key: 'work',
                    label: 'Work',
                    sub: '9am – 5pm',
                    block: { type: 'work', label: 'Work', start: '09:00', end: '17:00' },
                    autoAdd: true,
                  },
                  windDownDec != null && {
                    key: 'winddown',
                    label: 'Wind Down',
                    sub: `${toLabel(windDownDec)} – ${toLabel(toDec(bed))}`,
                    block: { type: 'other', label: 'Wind Down', start: decToHHMM(windDownDec), end: bed },
                    autoAdd: true,
                  },
                  {
                    key: 'prework',
                    label: 'Pre-Work',
                    sub: `${toLabel(preWorkDec)} – ${toLabel(toDec(workStart))}`,
                    block: { type: 'other', label: 'Pre-Work', start: decToHHMM(preWorkDec), end: workStart },
                    autoAdd: true,
                  },
                ].filter(Boolean)

                const recurringPresets = (() => {
                  try { return JSON.parse(localStorage.getItem('ciq_recurring_blocks') ?? '[]') } catch { return [] }
                })().map(r => ({
                  key: `recurring-${r.label}-${r.start}`,
                  label: r.label,
                  sub: `${toLabel(toDec(r.start))} – ${toLabel(toDec(r.end))}`,
                  block: r,
                  autoAdd: true,
                }))

                const allPresets = [...PRESETS, ...recurringPresets]
                const visible = allPresets.filter(p =>
                  !dismissedPresets.has(p.key) &&
                  !blocks.some(b => b.label === p.block.label && b.start === p.block.start)
                )
                return (
                  <div className="space-y-2">
                    <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                      Add scheduled items of your day
                    </p>
                    {visible.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {visible.map(p => {
                          const chipBg     = BLOCK_COLOR[p.block.type] ? `${BLOCK_COLOR[p.block.type]}18` : 'rgba(15,31,28,0.06)'
                          const chipBorder = `0.5px solid ${BLOCK_COLOR[p.block.type] ?? 'rgba(15,31,28,0.15)'}40`
                          const chipDot    = BLOCK_COLOR[p.block.type] ?? '#94A3B8'
                          return (
                            <div key={p.key} className="flex items-center rounded-full group"
                              style={{ backgroundColor: chipBg, border: chipBorder }}>
                              <button
                                onClick={() => {
                                  if (p.autoAdd) {
                                    setBlocks(prev => [...prev, { ...p.block, id: Date.now() }])
                                  } else {
                                    setAddForm({ ...p.block }); setShowAddForm(true)
                                  }
                                }}
                                className="flex items-center gap-2 pl-3 pr-2 py-1.5 text-[11px] font-medium"
                                style={{ color: 'var(--color-text)' }}
                              >
                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: chipDot }} />
                                <span>{p.label}</span>
                                <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>{p.sub}</span>
                                {p.autoAdd && <span style={{ color: 'var(--color-text-muted)', fontWeight: 400 }}>↺</span>}
                              </button>
                              <button
                                onClick={() => {
                                  setDismissedPresets(prev => new Set([...prev, p.key]))
                                  if (p.autoAdd) {
                                    try {
                                      const existing = JSON.parse(localStorage.getItem('ciq_recurring_blocks') ?? '[]')
                                      localStorage.setItem('ciq_recurring_blocks', JSON.stringify(
                                        existing.filter(r => !(r.label === p.block.label && r.start === p.block.start))
                                      ))
                                    } catch { /* ignore */ }
                                  }
                                }}
                                className="pr-2.5 py-1.5 text-[11px] leading-none opacity-0 group-hover:opacity-100 transition-opacity"
                                style={{ color: 'var(--color-text-muted)' }}
                              >×</button>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}

              {/* Plan events from calendar — rendered as all-day items alongside committed blocks */}
              {planEvents.map(e => (
                <div key={e.id}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl"
                  style={{ border: '0.5px solid rgba(245,158,11,0.28)', backgroundColor: 'rgba(245,158,11,0.06)' }}>
                  <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: '#F59E0B' }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-semibold">{e.name}</p>
                      <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full shrink-0"
                        style={{ backgroundColor: 'rgba(245,158,11,0.15)', color: '#92400E', letterSpacing: '0.02em' }}>
                        From calendar
                      </span>
                    </div>
                    <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>All day</p>
                  </div>
                </div>
              ))}

              {/* Committed items */}
              {blocks.map(b => {
                const dur = Math.max(0, toDec(b.end) - toDec(b.start))
                const isEditing = editingId === b.id

                if (isEditing) {
                  return (
                    <div key={b.id} className="rounded-xl px-3 py-2.5 space-y-2"
                      style={{ border: '0.5px solid rgba(0,200,150,0.35)', backgroundColor: 'rgba(0,200,150,0.03)' }}>
                      <div className="flex flex-wrap gap-1.5">
                        {TAG_OPTIONS.map(t => {
                          const active = editForm.type === t
                          return (
                            <button key={t}
                              onClick={() => setEditForm(f => ({ ...f, type: t }))}
                              className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                              style={active
                                ? { backgroundColor: '#0A1628', color: '#ffffff', fontWeight: 600 }
                                : { backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }
                              }
                            >{BLOCK_LABEL[t]}</button>
                          )
                        })}
                      </div>
                      <input
                        value={editForm.label || ''}
                        onChange={e => setEditForm(f => ({ ...f, label: e.target.value }))}
                        placeholder={`Name (e.g. "${BLOCK_LABEL[editForm.type]}")`}
                        className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
                        style={{ border: 'var(--border)', backgroundColor: '#FFFFFF', color: 'var(--color-text)' }}
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
                        <TimeInput value={editForm.start} onChange={v => setEditForm(f => ({ ...f, start: v }))} />
                        <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
                        <TimeInput value={editForm.end} onChange={v => setEditForm(f => ({ ...f, end: v }))} />
                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                            style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgba(15,31,28,0.06)' }}
                          >Cancel</button>
                          <button
                            onClick={() => {
                              setBlocks(prev => prev.map(x => x.id !== b.id ? x : {
                                ...x, ...editForm,
                                label: editForm.label?.trim() || BLOCK_LABEL[editForm.type],
                              }))
                              setEditingId(null)
                            }}
                            className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 hover:opacity-90 transition-opacity"
                            style={{ backgroundColor: 'var(--color-accent)', color: '#0A1628' }}
                          >Save</button>
                        </div>
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={b.id}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl cursor-pointer group"
                    style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.07)' }}
                    onClick={() => { setEditingId(b.id); setEditForm({ type: b.type, label: b.label, start: b.start, end: b.end }) }}>
                    <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: BLOCK_COLOR[b.type] ?? '#94A3B8' }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold">{b.label}</p>
                      <p className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                        {toLabel(toDec(b.start))} – {toLabel(toDec(b.end))} · {dur.toFixed(1)}h
                      </p>
                    </div>
                    <span className="text-[10px] opacity-0 group-hover:opacity-100 transition-opacity mr-1"
                      style={{ color: 'var(--color-text-muted)' }}>Edit</span>
                    <button
                      onClick={e => { e.stopPropagation(); setBlocks(prev => prev.filter(x => x.id !== b.id)) }}
                      className="text-sm leading-none shrink-0 hover:opacity-50 transition-opacity"
                      style={{ color: 'var(--color-text-muted)' }}
                    >×</button>
                  </div>
                )
              })}

              {/* Add form — collapsed by default */}
              {!showAddForm ? (
                <button
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                  style={{ backgroundColor: '#0A1628', color: '#fff' }}
                  onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(true) }}
                >+ Add custom</button>
              ) : (() => {
                  const addLabel = addForm.label.trim()
                  const isDupe = addLabel !== '' && takenLabels.has(addLabel.toLowerCase())
                  const canAdd = addLabel !== '' && !isDupe
                  return (
                <div className="rounded-xl px-3 py-2.5 space-y-2"
                  style={{ border: '0.5px dashed rgba(15,31,28,0.18)', backgroundColor: 'rgba(15,31,28,0.02)' }}>
                  {/* Name + duplicate error */}
                  <div className="space-y-1">
                    <input
                      autoFocus
                      value={addForm.label}
                      onChange={e => setAddForm(f => ({ ...f, label: e.target.value }))}
                      placeholder={`Name (e.g. "${BLOCK_LABEL[addForm.type] ?? 'Gym'}")`}
                      className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none"
                      style={{ border: isDupe ? '0.5px solid rgba(232,85,85,0.5)' : 'var(--border)', backgroundColor: '#FFFFFF', color: 'var(--color-text)' }}
                    />
                    {isDupe && (
                      <p className="text-[10px]" style={{ color: '#E85555' }}>
                        &quot;{addLabel}&quot; is already a preset or added item
                      </p>
                    )}
                  </div>
                  {/* Tags */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-medium shrink-0" style={{ color: 'var(--color-text-muted)' }}>Tag:</span>
                    {TAG_OPTIONS.map(t => {
                      const active = addForm.type === t
                      return (
                        <button key={t}
                          onClick={() => setAddForm(f => ({ ...f, type: t }))}
                          className="px-2.5 py-0.5 rounded-full text-[11px] capitalize transition-colors"
                          style={active
                            ? { backgroundColor: '#0A1628', color: '#ffffff', fontWeight: 600 }
                            : { backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }
                          }
                        >{BLOCK_LABEL[t]}</button>
                      )
                    })}
                  </div>
                  {/* Time + save-as-preset toggle + actions */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>Start</span>
                    <TimeInput value={addForm.start} onChange={v => setAddForm(f => ({ ...f, start: v }))} />
                    <span className="text-[10px] shrink-0" style={{ color: 'var(--color-text-muted)' }}>End</span>
                    <TimeInput value={addForm.end} onChange={v => setAddForm(f => ({ ...f, end: v }))} />
                    <button
                      onClick={() => setAddForm(f => ({ ...f, recurring: !f.recurring }))}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors shrink-0"
                      style={{
                        backgroundColor: addForm.recurring ? 'rgba(0,200,150,0.12)' : 'rgba(15,31,28,0.06)',
                        border: addForm.recurring ? '0.5px solid rgba(0,200,150,0.35)' : '0.5px solid transparent',
                        color: addForm.recurring ? '#00A87E' : 'var(--color-text-muted)',
                      }}
                    >
                      Save as preset
                    </button>
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        onClick={() => { setAddForm({ ...BLOCK_DEFAULTS, type: '' }); setShowAddForm(false) }}
                        className="px-2.5 py-1 rounded-lg text-[11px] shrink-0"
                        style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgba(15,31,28,0.06)' }}
                      >Cancel</button>
                      <button
                        disabled={!canAdd}
                        onClick={() => {
                          if (!canAdd) return
                          const newBlock = {
                            ...addForm,
                            type: addForm.type || 'other',
                            label: addForm.label.trim(),
                            id: Date.now(),
                          }
                          setBlocks(prev => [...prev, newBlock])
                          if (addForm.recurring) {
                            try {
                              const existing = JSON.parse(localStorage.getItem('ciq_recurring_blocks') ?? '[]')
                              const template = { type: newBlock.type, label: newBlock.label, start: newBlock.start, end: newBlock.end }
                              if (!existing.some(r => r.label === template.label && r.start === template.start)) {
                                localStorage.setItem('ciq_recurring_blocks', JSON.stringify([...existing, template]))
                              }
                            } catch { /* ignore */ }
                          }
                          setAddForm({ ...BLOCK_DEFAULTS, type: '' })
                          setShowAddForm(false)
                        }}
                        className="px-3 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition-opacity"
                        style={{ backgroundColor: 'var(--color-accent)', color: '#0A1628', opacity: canAdd ? 1 : 0.35, cursor: canAdd ? 'pointer' : 'not-allowed' }}
                      >Add</button>
                    </div>
                  </div>
                </div>
                  )
              })()}

              {/* Best ride window */}
              {windows.length > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl px-3 py-2"
                  style={{ backgroundColor: 'rgba(0,200,150,0.06)', border: '0.5px solid rgba(0,200,150,0.18)' }}>
                  <span className="text-[10px] font-medium" style={{ color: '#00A87E' }}>Best window</span>
                  <span className="data-value text-xs font-bold" style={{ color: '#00C896' }}>{bestWindow.duration}h</span>
                  <span className="data-value text-[10px]" style={{ color: 'rgba(0,168,126,0.70)' }}>
                    {toLabel(bestWindow.start)} – {toLabel(bestWindow.end)}
                  </span>
                </div>
              )}

            </div>

          </div>

          {/* ── Step 3: Modifiers ── */}
          <div className="card" style={{ padding: '14px 18px', boxShadow: '0 1px 3px rgba(15,31,28,0.07), 0 4px 14px rgba(15,31,28,0.08)' }}>
            <div className="flex items-center gap-2.5 mb-3">
              <span className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>3</span>
              <p className="section-title font-semibold" style={{ color: 'var(--color-header)' }}>Enter Modifiers</p>
            </div>
            <div className="pl-7 space-y-1.5">
              <ModifierRow
                label="Stress"
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'mild', label: 'Mild' },
                  { value: 'moderate', label: 'Moderate' },
                  { value: 'severe', label: 'Severe' },
                ]}
                value={stress}
                onChange={setStress}
              />
              <ModifierRow
                label="Injury"
                options={[
                  { value: 'none', label: 'None' },
                  { value: 'minor', label: 'Minor' },
                  { value: 'major', label: 'Major' },
                ]}
                value={injury}
                onChange={setInjury}
              />
            </div>
          </div>

          {/* ── Log button ── */}
          {hasCheckedIn ? (
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: '#00C896' }}>
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: '#00C896' }} />
                Day logged · readiness active
              </div>
              <button
                onClick={() => setHasCheckedIn(false)}
                className="text-[11px] px-2.5 py-1 rounded-full transition-colors"
                style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}
              >
                Update
              </button>
            </div>
          ) : (
            <button
              onClick={() => setHasCheckedIn(true)}
              className="w-full py-2.5 rounded-xl text-sm font-semibold transition-colors hover:opacity-90"
              style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}
            >
              Log today&apos;s readiness →
            </button>
          )}
        </div>
      </div>

      {/* ── Today's Recommendation — only after logging ── */}
      {hasCheckedIn && <div className="px-4 pb-4">
        <div className="rounded-2xl" style={{ padding: '14px 18px', backgroundColor: '#243330', boxShadow: '0 1px 3px rgba(15,31,28,0.12), 0 4px 14px rgba(15,31,28,0.18)' }}>
          <p className="section-title mb-2" style={{ color: '#ffffff' }}>Today&apos;s Recommendation</p>
          <div className="flex items-start gap-2.5">
            <span className="w-2 h-2 rounded-full mt-1 shrink-0" style={{ backgroundColor: rec.color }} />
            <div>
              <span className="text-sm font-semibold mr-2" style={{ color: '#ffffff' }}>{rec.type}</span>
              <span className="text-xs leading-relaxed" style={{ color: '#ffffff' }}>{rec.rationale}</span>
            </div>
          </div>
        </div>
      </div>}
    </div>
    </>
  )
}



function OverviewTab({
  seasonData, onSetupSeason, todayBlocks, setTodayBlocks, planEvents = [],
  whoopStatus, whoopLive, onConnectWhoop, onDisconnectWhoop,
  stress, setStress, injury, setInjury, hasCheckedIn, setHasCheckedIn, bed, setBed,
  rec, externalScore, modPenalty, totalFreeHours, windows, bestWindow,
}) {
  return (
    <div className="space-y-4">
      <DailyReadiness
        seasonData={seasonData}
        onSetupSeason={onSetupSeason}
        blocks={todayBlocks}
        setBlocks={setTodayBlocks}
        planEvents={planEvents}
        whoopStatus={whoopStatus}
        whoopLive={whoopLive}
        onConnectWhoop={onConnectWhoop}
        onDisconnectWhoop={onDisconnectWhoop}
        stress={stress} setStress={setStress}
        injury={injury} setInjury={setInjury}
        hasCheckedIn={hasCheckedIn} setHasCheckedIn={setHasCheckedIn}
        bed={bed} setBed={setBed}
        rec={rec}
        externalScore={externalScore}
        modPenalty={modPenalty}
        totalFreeHours={totalFreeHours}
        windows={windows}
        bestWindow={bestWindow}
      />
    </div>
  )
}
