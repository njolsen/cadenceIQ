import { useState, useRef, useEffect, useMemo } from 'react'
import { MONTH_NAMES, DAY_NAMES, monthsAround, daySummary } from './calendarData'
import DayAddModal from './DayAddModal'
import FitUpload from './FitUpload'
import CalendarEmpty from './CalendarEmpty'
import MonthView from './MonthView'
import { toggleDone } from './checkOff'
import TodayRecommendation from './TodayRecommendation'
import { APP_LAYOUT } from '../../../lib/native'
import ClearWeek from './ClearWeek'
import { weekDates, clearableItems } from './weekEdit'

// todayDate: today's date, which moves on at midnight (useToday(), CIQ-134); today: today's saved day.
export default function WeeklyCalendar({
  todayDate,
  seasonData,
  seasonWeeks = [],
  trainingPlan = null,
  recoveryHistory = null,
  activityByDate = {},
  athleteFtp,
  today,
  whoopLive,
  onAddRace,
  onUpdateRace,
  onRemoveRace,
  workouts = {},
  timeOffNotes = {},
  onAddWorkout,
  onUpdateWorkout,
  onRemoveWorkout,
  onClearWorkouts,
  booked = {},
  onActivitySelect,
  onActivitiesChanged,
  empty = false, // no plan, no rides and no races (CIQ-293)
}) {
  const [dayModal, setDayModal] = useState(null)   // null | { date, mode: 'pick'|'bike'|'gym'|'event'|'plan' }
  const [copiedItem, setCopiedItem] = useState(null) // item copied for paste to another day
  const [clearing, setClearing] = useState(null)   // the Monday of the week to clear
  const months = useMemo(() => monthsAround(todayDate), [todayDate])
  const monthsRef = useRef(months)
  useEffect(() => { monthsRef.current = months }, [months])

  // Everything shown on a day: planned workouts plus the races on that date (as 'event' items).
  const races = useMemo(() => seasonData?.races ?? [], [seasonData])
  const items = useMemo(() => {
    const out = { ...workouts }
    for (const r of races) out[r.date] = [...(out[r.date] ?? []), { ...r, type: 'event' }]
    return out
  }, [workouts, races])
  const isRace = id => races.some(r => r.id === id)

  function handleSaveWorkout(dateStr, workout) {
    if (workout.type === 'event') {
      const { type: _type, ...race } = workout
      onAddRace?.({ ...race, date: dateStr })
      return
    }
    onAddWorkout?.(dateStr, workout)
  }
  function handleRemoveWorkout(dateStr, workoutId) {
    if (isRace(workoutId)) { onRemoveRace?.(workoutId); return }
    onRemoveWorkout?.(dateStr, workoutId)
  }
  function handleUpdateWorkout(dateStr, updatedWorkout) {
    if (isRace(updatedWorkout.id)) {
      const { name, location, eventType, priority } = updatedWorkout
      onUpdateRace?.(updatedWorkout.id, { name, location, eventType, priority })
      return
    }
    onUpdateWorkout?.(dateStr, updatedWorkout)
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
    if (todayRow) scroller.scrollTop = getRelativeTop(todayRow) // today's week fully in view, no sliver of the one before (CIQ-290)
    const openTop = scroller.scrollTop

    // Header shows the month whose divider most recently passed the top band of the scroller.
    // At the opening position it stays on today's month: today's row can hold the 1st of next
    // month (Dec 31 → Jan 1), which would otherwise flip the header ahead.
    const syncHeader = () => {
      const now = new Date()
      let current = { year: now.getFullYear(), month: now.getMonth() }
      if (Math.abs(scroller.scrollTop - openTop) > 4) {
        const bandBottom = scroller.getBoundingClientRect().top + scroller.clientHeight * 0.12
        current = monthsRef.current[0]
        for (const r of monthsRef.current) {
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
    const idx  = months.findIndex(r => r.year === displayYear && r.month === displayMonth)
    const next = months[Math.max(0, Math.min(months.length - 1, idx + dir))]
    const el   = dividerRefs.current[next.key]
    if (el && scrollRef.current) scrollRef.current.scrollTo({ top: getRelativeTop(el) - 4, behavior: 'smooth' })
  }

  function getDaySummary(dateStr) {
    return daySummary(activityByDate[dateStr])
  }


  // An empty day opens the Add menu (CIQ-288); a day with items opens its list.
  function handleDaySelect(dateStr) {
    if (!items[dateStr]?.length) { handleDayAdd(dateStr); return }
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
    <div className={`${empty ? '' : 'h-full '}flex flex-col overflow-hidden ${APP_LAYOUT ? 'rounded-xl' : 'card'}`}
      style={APP_LAYOUT ? { backgroundColor: 'var(--color-white)', border: 'var(--border)' } : undefined}>

      {empty ? <CalendarEmpty onAdd={() => handleDayAdd(todayDate)} ftp={athleteFtp} onUploaded={onActivitiesChanged} /> : (<>
      {/* ── FROZEN: everything above the day grid ── */}
      <div className="shrink-0">

        {/* Yesterday → Today recommendation (not in the app, CIQ-308: the Overview has today) */}
        {!APP_LAYOUT && <TodayRecommendation
          today={today}
          whoopLive={whoopLive}
          activityByDate={activityByDate}
          userWorkouts={items}
          seasonData={seasonData}
          seasonWeeks={seasonWeeks}
          trainingPlan={trainingPlan}
          recoveryHistory={recoveryHistory}
          todayDate={todayDate}
          timeOff={timeOffNotes[todayDate] ?? null}
        />}

        {/* Month nav — centered; .fit upload on the right (its own row on a phone; in the app an icon in the same row, CIQ-308) */}
        {APP_LAYOUT ? (
          <div className="relative flex items-center justify-center gap-2 py-1" style={{ borderBottom: 'var(--border)' }} data-testid="month-bar">
            <button onClick={() => jumpMonth(-1)} aria-label="Previous month"
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>‹</button>
            <p className="font-semibold text-sm w-32 text-center">{MONTH_NAMES[displayMonth]} {displayYear}</p>
            <button onClick={() => jumpMonth(1)} aria-label="Next month"
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>›</button>
            <div className="absolute right-2 top-1/2 -translate-y-1/2"><FitUpload ftp={athleteFtp} onUploaded={onActivitiesChanged} iconOnly /></div>
          </div>
        ) : (
        <div className="relative flex flex-wrap items-center justify-center gap-2 py-1.5" style={{ borderBottom: 'var(--border)' }}>
          <div className="order-last w-full flex justify-center sm:order-none sm:w-auto sm:absolute sm:right-3 sm:top-1/2 sm:-translate-y-1/2 sm:justify-end sm:max-w-[calc(50%-120px)]">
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
        )}

        {/* Day-of-week headers (the phone list names each day itself) */}
        <div className="hidden sm:flex items-stretch" style={{ borderBottom: '1px solid rgb(var(--rgb-ink) / 0.20)' }}>
          <div className="shrink-0" style={{ width: 3 }} />
          <div className="grid flex-1" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {DAY_NAMES.map(d => (
              <div key={d} className="text-center text-xs font-semibold py-2"
                style={{ color: 'var(--color-text-muted)', borderRight: '1px solid rgb(var(--rgb-ink) / 0.20)' }}>{d}</div>
            ))}
          </div>
          <div className="text-center text-xs font-semibold py-2 hidden sm:flex items-center justify-center"
            style={{ width: 112, color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.09)' }}>
            Total
          </div>
        </div>
      </div>

      {/* ── SCROLLABLE: month grids ── */}
      <div ref={scrollRef} data-cal-scroll className="flex-1 overflow-y-auto">
        <MonthView
          todayDate={todayDate}
          months={months}
          dividerRefs={dividerRefs}
          todayRowRef={todayRowRef}
          onDaySelect={handleDaySelect}
          onDayAdd={handleDayAdd}
          onDaySelectItem={handleDaySelectItem}
          onRemoveItem={handleRemoveWorkout}
          onCopyItem={item => setCopiedItem(item)}
          onPasteToDay={dateStr => {
            if (!copiedItem) return
            // A pasted copy is the rider's own workout, not a plan session, and not done yet.
            const { id, planId, keySession, done, ...rest } = copiedItem
            handleSaveWorkout(dateStr, rest)
            setCopiedItem(null)
          }}
          copiedItem={copiedItem}
          getDaySummary={getDaySummary}
          userWorkouts={items}
          booked={booked}
          seasonWeeks={seasonWeeks}
          trainingPlan={trainingPlan}
          timeOffNotes={timeOffNotes}
          onActivitySelect={onActivitySelect}
          onToggleDone={(dateStr, item) => handleUpdateWorkout(dateStr, toggleDone(item))}
          onMoveItem={(_from, to, item) => handleUpdateWorkout(to, item)}
          onClearWeek={setClearing}
        />
      </div>
      </>)}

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
          addMode={dayModal.addMode ?? true}
          selectedItemId={dayModal.selectedItemId ?? null}
          onCopyItem={item => setCopiedItem(item)}
          seasonRaces={races}
          dayRides={activityByDate[dayModal.date] ?? []}
          onClearWeek={clearableItems(weekDates(dayModal.date), items, activityByDate, todayDate).length > 0 ? () => { setClearing(weekDates(dayModal.date)[0]); setDayModal(null) } : null}
        />
      )}

      {clearing && (
        <ClearWeek
          monday={clearing}
          items={clearableItems(weekDates(clearing), items, activityByDate, todayDate)}
          onClear={onClearWorkouts}
          onClose={() => setClearing(null)}
        />
      )}
    </div>
  )
}
