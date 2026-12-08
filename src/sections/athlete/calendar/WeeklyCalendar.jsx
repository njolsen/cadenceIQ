import { useState, useRef, useEffect, useMemo } from 'react'
import { TRAINING_PLAN, MONTH_NAMES, DAY_NAMES, MONTHS_RANGE } from './calendarData'
import DayAddModal from './DayAddModal'
import FitUpload from './FitUpload'
import MonthView from './MonthView'
import TodayRecommendation from './TodayRecommendation'

export default function WeeklyCalendar({
  seasonData,
  activityByDate = {},
  athleteFtp,
  readinessScore,
  wakeTime,
  onAddRace,
  onUpdateRace,
  onRemoveRace,
  onAddPlanEvent,
  onRemovePlanEvent,
  scheduleBlocks = [],
  onActivitySelect,
  onActivitiesChanged,
}) {
  const [dayModal, setDayModal] = useState(null)   // null | { date, mode: 'pick'|'bike'|'gym'|'event'|'plan' }
  // Planned workouts (bike / gym / plan). Races are not kept here: they come from seasonData.
  const [userWorkouts, setUserWorkouts] = useState(() => {
    try {
      const all = JSON.parse(localStorage.getItem('ciq_user_workouts') ?? '{}')
      return Object.fromEntries(Object.entries(all).map(([d, items]) => [d, (items ?? []).filter(w => w.type !== 'event')]))
    }
    catch { return {} }
  }) // { dateStr: [workout] }
  const [sessionOverrides, setSessionOverrides] = useState({}) // { dateStr: { ...override fields } }
  const [copiedItem, setCopiedItem] = useState(null) // item copied for paste to another day

  // Everything shown on a day: planned workouts plus the races on that date (as 'event' items).
  const races = useMemo(() => seasonData?.races ?? [], [seasonData])
  const items = useMemo(() => {
    const out = { ...userWorkouts }
    for (const r of races) out[r.date] = [...(out[r.date] ?? []), { ...r, type: 'event' }]
    return out
  }, [userWorkouts, races])
  const isRace = id => races.some(r => r.id === id)

  function persist(next) {
    try { localStorage.setItem('ciq_user_workouts', JSON.stringify(next)) } catch {}
  }

  function handleUpdateSession(dateStr, updates) {
    setSessionOverrides(prev => ({ ...prev, [dateStr]: { ...(prev[dateStr] ?? {}), ...updates } }))
  }

  function handleSaveWorkout(dateStr, workout) {
    if (workout.type === 'event') {
      const { type: _type, ...race } = workout
      onAddRace?.({ ...race, date: dateStr })
      return
    }
    const id = Date.now()
    const next = { ...userWorkouts, [dateStr]: [...(userWorkouts[dateStr] ?? []), { id, ...workout }] }
    setUserWorkouts(next)
    persist(next)
    if (workout.type === 'plan') {
      onAddPlanEvent?.({ id, date: dateStr, name: workout.name })
    }
  }
  function handleRemoveWorkout(dateStr, workoutId) {
    if (isRace(workoutId)) { onRemoveRace?.(workoutId); return }
    const removed = userWorkouts[dateStr]?.find(w => w.id === workoutId)
    const next = { ...userWorkouts, [dateStr]: (userWorkouts[dateStr] ?? []).filter(w => w.id !== workoutId) }
    setUserWorkouts(next)
    persist(next)
    if (removed?.type === 'plan') onRemovePlanEvent?.(workoutId)
  }
  function handleUpdateWorkout(dateStr, updatedWorkout) {
    if (isRace(updatedWorkout.id)) {
      const { name, location, eventType, priority } = updatedWorkout
      onUpdateRace?.(updatedWorkout.id, { name, location, eventType, priority })
      return
    }
    const next = { ...userWorkouts, [dateStr]: (userWorkouts[dateStr] ?? []).map(w => w.id === updatedWorkout.id ? updatedWorkout : w) }
    setUserWorkouts(next)
    persist(next)
  }


  // ── Scroll state: month header + ‹ › jumps ────────────────────────────────
  const scrollRef    = useRef(null)
  const dividerRefs  = useRef({})
  const todayRowRef  = useRef(null)
  const [displayYear,  setDisplayYear]  = useState(() => new Date().getFullYear())
  const [displayMonth, setDisplayMonth] = useState(() => new Date().getMonth())

  const getRelativeTop = el => {
    const scroller = scrollRef.current
    return scroller.scrollTop + el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  }

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return

    // Open on today's week.
    const todayRow = todayRowRef.current
    if (todayRow) scroller.scrollTop = getRelativeTop(todayRow) - 8
    const openTop = scroller.scrollTop

    // Header shows the month whose divider most recently passed the top band of the scroller.
    // At the opening position it stays on today's month: today's row can hold the 1st of next
    // month (Dec 31 → Jan 1), which would otherwise flip the header ahead.
    const syncHeader = () => {
      const now = new Date()
      let current = { year: now.getFullYear(), month: now.getMonth() }
      if (Math.abs(scroller.scrollTop - openTop) > 4) {
        const bandBottom = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.12
        current = MONTHS_RANGE[0]
        for (const r of MONTHS_RANGE) {
          const el = dividerRefs.current[r.key]
          if (el && el.getBoundingClientRect().top <= bandBottom) current = r
        }
      }
      setDisplayYear(current.year)
      setDisplayMonth(current.month)
    }

    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(syncHeader)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => { scroller.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame) }
  }, [])

  const jumpMonth = dir => {
    const idx  = MONTHS_RANGE.findIndex(r => r.year === displayYear && r.month === displayMonth)
    const next = MONTHS_RANGE[Math.max(0, Math.min(MONTHS_RANGE.length - 1, idx + dir))]
    const el   = dividerRefs.current[next.key]
    if (el && scrollRef.current) scrollRef.current.scrollTo({ top: getRelativeTop(el) - 4, behavior: 'smooth' })
  }

  function fmtSecs(s) {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
    return h ? `${h}h ${m}m` : `${m}m`
  }

  function getDaySummary(dateStr) {
    const acts = activityByDate[dateStr]
    if (!acts?.length) return null
    const sorted = [...acts].sort((a, b) => b.moving_time_s - a.moving_time_s)
    const totalTSS  = acts.reduce((s, a) => s + (a.est_tss || 0), 0)
    const totalSecs = acts.reduce((s, a) => s + (a.moving_time_s || 0), 0)
    const totalDist = acts.reduce((s, a) => s + parseFloat(a.distance_mi || 0), 0)
    return {
      count: acts.length,
      totalTSS: Math.round(totalTSS),
      tssEstimated: acts.some(a => a.tss_estimated), // any ride scored without power → show as "~"
      totalDuration: fmtSecs(totalSecs),
      totalDist: totalDist.toFixed(1),
      primary: sorted[0],
      all: sorted,
    }
  }


  function handleDaySelect(dateStr) {
    const hasUserItems = (items[dateStr]?.length ?? 0) > 0
    const hasPlanned = !!TRAINING_PLAN[dateStr] && !sessionOverrides[dateStr]?.skipped
    if (!hasUserItems && !hasPlanned) return
    setDayModal({ date: dateStr, mode: 'pick', addMode: false })
  }

  function handleDayAdd(dateStr) {
    setDayModal({ date: dateStr, mode: 'pick', addMode: true })
  }

  function handleDaySelectItem(dateStr, itemId) {
    const item = items[dateStr]?.find(w => w.id === itemId)
    if (item?.type === 'bike') {
      setDayModal({ date: dateStr, mode: 'edit_bike', addMode: false, selectedItemId: itemId })
    } else {
      setDayModal({ date: dateStr, mode: 'pick', addMode: false, selectedItemId: itemId })
    }
  }

  return (
    <div className="h-full flex flex-col overflow-hidden rounded-2xl"
      style={{ backgroundColor: 'var(--color-white)', border: 'var(--border)', boxShadow: '0 1px 6px rgb(var(--rgb-ink) / 0.07)' }}>

      {/* ── FROZEN: everything above the day grid ── */}
      <div className="shrink-0">

        {/* Yesterday → Today recommendation */}
        <div className="px-4 py-2.5" style={{ borderBottom: 'var(--border)' }}>
          <TodayRecommendation
            readinessScore={readinessScore}
            wakeTime={wakeTime}
            activityByDate={activityByDate}
            userWorkouts={items}
            athleteFtp={athleteFtp}
            seasonData={seasonData}
            scheduleBlocks={scheduleBlocks}
          />
        </div>

        {/* Month nav — centered; .fit upload on the right */}
        <div className="relative flex items-center justify-center gap-2 py-1.5" style={{ borderBottom: 'var(--border)' }}>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex justify-end" style={{ maxWidth: 'calc(50% - 120px)' }}>
            <FitUpload ftp={athleteFtp} onUploaded={onActivitiesChanged} />
          </div>
          <button onClick={() => jumpMonth(-1)}
            className="w-6 h-6 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>‹</button>
          <p className="font-semibold text-sm w-28 text-center">{MONTH_NAMES[displayMonth]} {displayYear}</p>
          <button onClick={() => jumpMonth(1)}
            className="w-6 h-6 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>›</button>
        </div>

        {/* Day-of-week headers */}
        <div className="flex items-stretch" style={{ borderBottom: '1px solid rgb(var(--rgb-ink) / 0.20)' }}>
          <div className="grid flex-1" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {DAY_NAMES.map(d => (
              <div key={d} className="text-center text-xs font-semibold uppercase tracking-wide py-2"
                style={{ color: 'var(--color-text-muted)', borderRight: '1px solid rgb(var(--rgb-ink) / 0.20)' }}>{d}</div>
            ))}
          </div>
          <div className="text-center text-xs font-semibold uppercase tracking-wide py-2 flex items-center justify-center"
            style={{ width: 112, color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.09)' }}>
            Total
          </div>
        </div>
      </div>

      {/* ── SCROLLABLE: month grids ── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <MonthView
          dividerRefs={dividerRefs}
          todayRowRef={todayRowRef}
          onDaySelect={handleDaySelect}
          onDayAdd={handleDayAdd}
          onDaySelectItem={handleDaySelectItem}
          onRemoveItem={handleRemoveWorkout}
          onCopyItem={item => setCopiedItem(item)}
          onSkipSession={dateStr => handleUpdateSession(dateStr, { skipped: true })}
          onPasteToDay={dateStr => { if (copiedItem) { const { id, ...rest } = copiedItem; handleSaveWorkout(dateStr, rest); setCopiedItem(null) } }}
          copiedItem={copiedItem}
          getDaySummary={getDaySummary}
          userWorkouts={items}
          sessionOverrides={sessionOverrides}
          scheduleBlocks={scheduleBlocks}
          onActivitySelect={onActivitySelect}
        />
      </div>

      {/* ── Day add modal ── */}
      {dayModal && (
        <DayAddModal
          date={dayModal.date}
          mode={dayModal.mode}
          onSetMode={mode => setDayModal({ ...dayModal, mode })}
          onSave={w => { handleSaveWorkout(dayModal.date, w); setDayModal(null) }}
          onClose={() => setDayModal(null)}
          athleteFtp={athleteFtp}
          dayWorkouts={items[dayModal.date] ?? []}
          onRemoveWorkout={id => handleRemoveWorkout(dayModal.date, id)}
          onUpdateWorkout={w => handleUpdateWorkout(dayModal.date, w)}
          plannedSession={TRAINING_PLAN[dayModal.date] ?? null}
          sessionOverride={sessionOverrides[dayModal.date] ?? null}
          onUpdateSession={updates => handleUpdateSession(dayModal.date, updates)}
          addMode={dayModal.addMode ?? true}
          selectedItemId={dayModal.selectedItemId ?? null}
          onCopyItem={item => setCopiedItem(item)}
          seasonRaces={races}
        />
      )}

    </div>
  )
}
