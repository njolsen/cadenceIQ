import { useState, useEffect, useMemo, useRef } from 'react'
import { useProfile } from '../../context/ProfileContext'
import RidesStatus from '../../components/RidesStatus'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import { loadRides, RIDES_CHANGED } from '../../services/ridesApi'
import { loadHealthDays, wearableSyncDone } from '../../services/recoveryApi'
import { healthDays } from '../../lib/healthDays'
import { useAuth } from '../../context/AuthContext'
import { todayIso } from '../../lib/dates'
import { pmcSeries, extendTo, historyStart, addDays } from '../../lib/pmc'
import { loadDailyMetrics, saveDailyMetrics } from '../../services/dailyMetricsApi'
import { useLoad } from '../../hooks/useLoad'
import ReadinessJournal from './ReadinessJournal'
import MyLabTab from './lab/MyLabTab'
import LoadTab from './LoadTab'
import PerformanceTab from './PerformanceTab'
import HealthTab from './HealthTab'
import RangeSelector from './RangeSelector'
import PageHero from '../../components/PageHero'
import { loadTiles, performanceTiles } from './analyticsTiles'
import { useFeature } from '../../hooks/useTier'
import { RANGES } from './analyticsCharts'

const TABS   = ['Load', 'Performance', 'Health', 'Journal', 'My Lab']
// Tabs that don't read the rides (no range, no rides status).
const NO_RIDES = ['Health', 'My Lab']
const HEALTH_DAYS = 365 // the longest range
// The header's line for each tab (CIQ-296).
const SUMMARIES = {
  Load: 'Fitness, fatigue and form, worked out from your rides.',
  Performance: 'Your power, volume and how much you rode.',
  Health: 'Recovery, HRV and sleep from your wearable.',
  Journal: 'What the advice said, and what you did.',
  'My Lab': 'Your lab tests and the numbers rides can use.',
}

// initialTab: the tab to open on (the Overview's links open Journal, Health or Load).
export default function AnalyticsSection({ embedded = false, initialTab = 'Load', timeOffPlan = null, ctlTarget = null }) {
  const { profile } = useProfile()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [activeTab, setActiveTab]     = useState(initialTab)
  const [picked, setRange]            = useState(RANGES[1]) // default 12W
  // Free shows the last 90 days (CIQ-158): longer ranges are locked, and a range picked on a
  // higher tier falls back to 12W. The rides themselves are all kept.
  const historyGate = useFeature('analytics')
  const maxDays = historyGate.ready ? historyGate.limit : null
  const range = maxDays != null && picked.days > maxDays ? RANGES[1] : picked
  const [healthKey, setHealthKey]     = useState(0)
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

  // Rides keep showing while they load again (a new FTP or an import).
  const rides = useLoad(`${userId}|${profile.ftp}|${profile.thresholdHr}|${reloadKey}`,
    () => loadRides(userId, historyStart(today), today, { ftp: profile.ftp, thresholdHr: profile.thresholdHr }), { keep: true })
  const activities  = useMemo(() => (rides.value ? Object.values(rides.value.byDate).flat() : []), [rides.value])
  const ridesStatus = rides.status === 'ready' ? rides.value.status : rides.status === 'error' ? 'error' : 'loading' // 'loading' | 'ready' | 'saved' | 'error'

  // A history import (CIQ-148) saved rides: read them again (fitness is recomputed and saved).
  useEffect(() => {
    const reload = () => setReloadKey(k => k + 1)
    window.addEventListener(RIDES_CHANGED, reload)
    return () => window.removeEventListener(RIDES_CHANGED, reload)
  }, [])

  // Health from saved recovery days, any wearable (CIQ-131), after a Whoop sync that's running.
  const healthLoad = useLoad(`${userId}|${today}|${healthKey}|${profile.healthSource}`,
    () => wearableSyncDone(userId)
      .then(() => loadHealthDays(userId, addDays(today, -HEALTH_DAYS), today))
      .then(days => healthDays(days, profile.healthSource)))
  const health = { ready: healthLoad.value, error: null }[healthLoad.status] // undefined = loading, null = failed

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

  // Load and Performance put their numbers in the header; the other tabs show the line only.
  const heroTiles = activeTab === 'Load' && pmc ? loadTiles(pmc, range.days, ctlTarget)
    : activeTab === 'Performance' && ridesIn ? performanceTiles(activities, range, profile)
    : null
  const heroLoading = (activeTab === 'Load' || activeTab === 'Performance') && !heroTiles && ridesStatus === 'loading'

  return (
    <div className={embedded ? 'pb-6' : 'max-w-4xl mx-auto px-6 py-6'}>
      <PageHero testId="analytics-hero" eyebrow="Analytics" title="Training insights" as={embedded ? 'h2' : 'h1'}
        summary={SUMMARIES[activeTab]} tiles={heroTiles} loading={heroLoading} tileCount={activeTab === 'Load' && ctlTarget ? 4 : activeTab === 'Load' ? 3 : 4} />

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
        {activeTab !== 'Journal' && activeTab !== 'My Lab' && <RangeSelector range={range} onRange={setRange} maxDays={maxDays} />}
      </div>

      {(ridesStatus === 'loading' || ridesStatus === 'error') && !(activeTab === 'Load' && pmc) && !NO_RIDES.includes(activeTab) ? (
        <div className="h-56 flex items-center justify-center">
          <div className="w-full max-w-xl"><RidesStatus status={ridesStatus} onRetry={() => setReloadKey(k => k + 1)} /></div>
        </div>
      ) : (
        <>
          {ridesStatus !== 'ready' && !NO_RIDES.includes(activeTab) && (
            <div className="mb-4"><RidesStatus status={ridesStatus} onRetry={() => setReloadKey(k => k + 1)} /></div>
          )}
          {activeTab === 'Load'        && <LoadTab        pmc={pmc ?? []} range={range} ctlTarget={ctlTarget} rides={activities} />}
          {activeTab === 'Performance' && <PerformanceTab activities={activities} range={range} weight={profile.weight} today={today} />}
          {activeTab === 'Health'      && <HealthTab      days={health} range={range} today={today} onRetry={() => setHealthKey(k => k + 1)} />}
          {activeTab === 'Journal'     && <ReadinessJournal userId={userId} activities={activities} today={today} timeOffPlan={timeOffPlan} />}
          {activeTab === 'My Lab'      && <MyLabTab userId={userId} units={profile.units} today={today} />}
          {!NO_RIDES.includes(activeTab) && <GarminNotice rides={activities} className="mt-3" />}
          {!NO_RIDES.includes(activeTab) && <WahooNotice rides={activities} className="mt-1" />}
        </>
      )}
    </div>
  )
}
