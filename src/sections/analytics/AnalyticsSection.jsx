import { useState, useEffect, useMemo, useRef } from 'react'
import { useProfile } from '../../context/ProfileContext'
import RidesStatus from '../../components/RidesStatus'
import GarminNotice from '../../components/GarminNotice'
import { loadRides, RIDES_CHANGED } from '../../services/ridesApi'
import { loadHealthDays, wearableSyncDone } from '../../services/recoveryApi'
import { healthDays } from '../../lib/healthDays'
import { useAuth } from '../../context/AuthContext'
import { todayIso } from '../../lib/dates'
import { pmcSeries, extendTo, historyStart, addDays } from '../../lib/pmc'
import { loadDailyMetrics, saveDailyMetrics } from '../../services/dailyMetricsApi'
import ReadinessJournal from './ReadinessJournal'
import LoadTab from './LoadTab'
import PerformanceTab from './PerformanceTab'
import HealthTab from './HealthTab'
import RangeSelector from './RangeSelector'
import { RANGES } from './analyticsCharts'

const TABS   = ['Load', 'Performance', 'Health', 'Journal']
const HEALTH_DAYS = 365 // the longest range

// initialTab: the tab to open on (the Overview's links open Journal, Health or Load).
export default function AnalyticsSection({ embedded = false, initialTab = 'Load', timeOffPlan = null, ctlTarget = null }) {
  const { profile } = useProfile()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [activeTab, setActiveTab]     = useState(initialTab)
  const [range, setRange]             = useState(RANGES[1]) // default 12W
  const [activities, setActivities]   = useState([])
  const [health, setHealth]           = useState(undefined) // saved recovery days (CIQ-131): undefined = loading, null = failed
  const [healthKey, setHealthKey]     = useState(0)
  const [ridesStatus, setRidesStatus] = useState('loading') // 'loading' | 'ready' | 'saved' | 'error'
  const [reloadKey, setReloadKey]     = useState(0)
  const [storedPmc, setStoredPmc]     = useState(undefined) // daily_metrics: undefined = loading, null = none / local-only
  const savedFor = useRef(null)
  const [today] = useState(todayIso)

  // Stored fitness first, so the Load tab draws before the rides arrive.
  useEffect(() => {
    let current = true
    loadDailyMetrics(userId)
      .then(rows => { if (current) setStoredPmc(rows?.length ? rows : null) })
      .catch(() => { if (current) setStoredPmc(null) })
    return () => { current = false }
  }, [userId])

  useEffect(() => {
    const end   = today
    const start = historyStart(end)

    let current = true
    setRidesStatus('loading')
    loadRides(userId, start, end, profile.ftp)
      .then(data => { if (current) { setActivities(Object.values(data.byDate).flat()); setRidesStatus(data.status) } })
      .catch(() => { if (current) setRidesStatus('error') })
    return () => { current = false }
  }, [userId, profile.ftp, reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // A history import (CIQ-148) saved rides: read them again (fitness is recomputed and saved).
  useEffect(() => {
    const reload = () => setReloadKey(k => k + 1)
    window.addEventListener(RIDES_CHANGED, reload)
    return () => window.removeEventListener(RIDES_CHANGED, reload)
  }, [])

  // Health from saved recovery days, any wearable (CIQ-131), after a Whoop sync that's running.
  useEffect(() => {
    let current = true
    setHealth(undefined)
    wearableSyncDone(userId)
      .then(() => loadHealthDays(userId, addDays(today, -HEALTH_DAYS), today))
      .then(days => { if (current) setHealth(healthDays(days, profile.healthSource)) })
      .catch(() => { if (current) setHealth(null) })
    return () => { current = false }
  }, [userId, today, healthKey, profile.healthSource])

  const ridesIn = ridesStatus === 'ready' || ridesStatus === 'saved'
  const computedPmc = useMemo(() => (ridesIn ? pmcSeries(activities, today) : null), [ridesIn, activities, today])
  const pmc = computedPmc ?? (storedPmc ? extendTo(storedPmc, today) : null)

  // Keep daily_metrics current: save the days that changed since the last stored run.
  useEffect(() => {
    if (!computedPmc || storedPmc === undefined || savedFor.current === computedPmc) return
    savedFor.current = computedPmc
    saveDailyMetrics(userId, computedPmc, storedPmc, profile.ftp)
      .catch(err => console.warn('Fitness not saved:', err.message))
  }, [computedPmc, storedPmc]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={embedded ? 'pb-6' : 'max-w-4xl mx-auto px-6 py-6'}>
      {!embedded && (
        <div className="mb-6">
          <p className="section-title mb-1">Analytics</p>
          <h1 className="text-2xl font-semibold">Training insights</h1>
        </div>
      )}

      {/* Tab bar + range selector */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
        <div className="flex items-center gap-5" role="tablist">
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} role="tab" aria-selected={activeTab === tab}
              className={`tab-pill ${activeTab === tab ? 'active' : ''}`}>
              {tab}
            </button>
          ))}
        </div>
        {activeTab !== 'Journal' && <RangeSelector range={range} onRange={setRange} />}
      </div>

      {(ridesStatus === 'loading' || ridesStatus === 'error') && !(activeTab === 'Load' && pmc) && activeTab !== 'Health' ? (
        <div className="h-56 flex items-center justify-center">
          <div className="w-full max-w-xl"><RidesStatus status={ridesStatus} onRetry={() => setReloadKey(k => k + 1)} /></div>
        </div>
      ) : (
        <>
          {ridesStatus !== 'ready' && activeTab !== 'Health' && (
            <div className="mb-4"><RidesStatus status={ridesStatus} onRetry={() => setReloadKey(k => k + 1)} /></div>
          )}
          {activeTab === 'Load'        && <LoadTab        pmc={pmc ?? []} range={range} ctlTarget={ctlTarget} />}
          {activeTab === 'Performance' && <PerformanceTab activities={activities} range={range} profile={profile} />}
          {activeTab === 'Health'      && <HealthTab      days={health} range={range} today={today} onRetry={() => setHealthKey(k => k + 1)} />}
          {activeTab === 'Journal'     && <ReadinessJournal userId={userId} activities={activities} today={today} timeOffPlan={timeOffPlan} />}
          {activeTab !== 'Health' && <GarminNotice rides={activities} className="mt-3" />}
        </>
      )}
    </div>
  )
}
