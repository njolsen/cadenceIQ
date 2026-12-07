import { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import { zoneColor } from './trainingRec'
import { estTSSFromSegs } from '../../utils/trainingLoad'
import { uploadFitFile } from '../../services/activitiesApi'
import { useUserWorkouts } from '../../context/WorkoutsContext'

function BikeIcon({ size = 11, color = 'currentColor' }) {
  const s = { stroke: color }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', overflow: 'visible' }}>
      <circle cx="6" cy="17" r="4.5" style={{ ...s, strokeWidth: 2 }}/>
      <circle cx="18" cy="17" r="4.5" style={{ ...s, strokeWidth: 2 }}/>
      <path d="M6,17 L11,17 L8.5,9 L6,17" style={{ fill: color, stroke: color, strokeWidth: 0.5 }}/>
      <line x1="8.5" y1="9" x2="16" y2="9" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="11" y1="17" x2="17" y2="12" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="17" y1="12" x2="18" y2="17" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="8.5" y1="9" x2="8.5" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="6" y1="6" x2="11" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="16" y1="9" x2="16" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="14" y1="6" x2="19" y2="6" style={{ ...s, strokeWidth: 2 }}/>
    </svg>
  )
}

function DumbbellIcon({ size = 11, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', fill: color }}>
      <rect x="1" y="7" width="3" height="6" rx="1"/>
      <rect x="4" y="8.5" width="4" height="3" rx="0.5"/>
      <rect x="8" y="9" width="4" height="2" rx="0.5"/>
      <rect x="12" y="8.5" width="4" height="3" rx="0.5"/>
      <rect x="16" y="7" width="3" height="6" rx="1"/>
    </svg>
  )
}

function FlagIcon({ size = 11, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', fill: color }}>
      <rect x="3" y="2" width="2" height="16" rx="1"/>
      <path d="M5 2 L17 2 L17 10 L5 10 Z"/>
      <rect x="5" y="2" width="4" height="4" style={{ fill: 'white' }}/>
      <rect x="9" y="6" width="4" height="4" style={{ fill: 'white' }}/>
      <rect x="13" y="2" width="4" height="4" style={{ fill: 'white' }}/>
    </svg>
  )
}

function CalendarIcon({ size = 11, color = 'currentColor' }) {
  const s = { stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', overflow: 'visible' }}>
      <rect x="3" y="4" width="18" height="18" rx="2" style={s} />
      <line x1="16" y1="2" x2="16" y2="6" style={s} />
      <line x1="8" y1="2" x2="8" y2="6" style={s} />
      <line x1="3" y1="10" x2="21" y2="10" style={s} />
    </svg>
  )
}

function UploadIcon({ size = 10, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none"
      stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      style={{ display: 'block', flexShrink: 0 }}>
      <path d="M10 13V4M6 8l4-4 4 4"/>
      <line x1="3" y1="16" x2="17" y2="16"/>
    </svg>
  )
}

function SportIcon({ sport, type, size = 11, color }) {
  const s = (sport || type || '').toLowerCase()
  if (s.includes('cycling') || s.includes('bike') || s.includes('virtual') || s.includes('ride')) {
    return <BikeIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s.includes('gym') || s.includes('strength') || s.includes('weight')) {
    return <DumbbellIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s.includes('event') || s.includes('race') || s.includes('flag')) {
    return <FlagIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s.includes('plan')) {
    return <CalendarIcon size={size} color={color ?? 'currentColor'} />
  }
  return null
}

function localIso(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}
const TODAY = localIso()

// ─── Training plan data ───────────────────────────────────────────────────────
// Full June 2026 training plan — keyed by ISO date string

const TRAINING_PLAN = {}

const LIFE_EVENTS = [
  { date: '2026-06-02', name: 'Team dinner', type: 'social', time: 'Evening' },
  { date: '2026-06-05', name: 'School play', type: 'family', time: 'Evening' },
]

// ─── Life event modal data ────────────────────────────────────────────────────

const EVENT_TYPES = [
  { id: 'social',  label: 'Social / celebration' },
  { id: 'travel',  label: 'Travel' },
  { id: 'family',  label: 'Family commitment' },
  { id: 'work',    label: 'Work stress' },
  { id: 'illness', label: 'Illness' },
  { id: 'sleep',   label: 'Poor sleep' },
  { id: 'other',   label: 'Other' },
]
const SLEEP_OPTS   = ['None', '1–2 nights', 'Several nights']
const ALCOHOL_OPTS = ['None', 'A little', 'Moderate', 'Significant']
const TRAIN_OPTS   = ['Yes fully', 'Modified only', 'No training']

function lifeLoadScore(form) {
  let s = 0
  s += { None: 0, '1–2 nights': 18, 'Several nights': 35 }[form.sleep] ?? 0
  s += { None: 0, 'A little': 8, Moderate: 18, Significant: 30 }[form.alcohol] ?? 0
  s += Math.round((form.stress / 10) * 25)
  s += { 'Yes fully': 0, 'Modified only': 5, 'No training': 10 }[form.canTrain] ?? 0
  return Math.min(s, 100)
}
function severityLabel(score) {
  if (score < 20) return { label: 'Low',      color: '#00A87E', bg: 'rgba(0,200,150,0.10)' }
  if (score < 45) return { label: 'Moderate', color: '#B87000', bg: 'rgba(245,166,35,0.12)' }
  if (score < 70) return { label: 'High',     color: '#C02020', bg: 'rgba(232,85,85,0.12)' }
  return               { label: 'Very high', color: '#900000', bg: 'rgba(192,32,32,0.14)' }
}
function trainingImpacts(form, score) {
  const i = []
  if (form.sleep === 'Several nights') i.push('Recovery sessions extended by 20–30 min for the next 2 days')
  if (form.sleep !== 'None')           i.push('High-intensity intervals moved or reduced in volume')
  if (form.alcohol === 'Significant')  i.push('Threshold and VO2 sessions reduced by one interval block')
  if (form.alcohol !== 'None')         i.push('Hydration targets increased +500ml for 24 hours post-event')
  if (form.stress > 6)                 i.push('Mental stress flag added — coach notified if stress > 7')
  if (form.canTrain === 'No training') i.push('Training paused for the event day; auto-resuming the following day')
  if (form.canTrain === 'Modified only') i.push('Sessions on the event day auto-adjusted to Z1 recovery only')
  if (score > 60)                      i.push('Weekly TSS target reduced by ~15% to manage overall life load')
  if (i.length === 0)                  i.push('No automatic adjustments required — training continues as planned')
  return i
}

// ─── Calendar helpers ─────────────────────────────────────────────────────────

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
}

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December']
const DAY_NAMES   = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']

// ─── Main component ───────────────────────────────────────────────────────────

const WeeklyCalendar = forwardRef(function WeeklyCalendar({
  seasonData,
  activityByDate = {},
  athleteFtp = 295,
  onAddCalendarEvent,
  onRemoveCalendarEvent,
  scheduleBlocks = [],
  onActivitySelect,
  onFitUpload,
}, ref) {
  const [currentMonth] = useState(() => { const n = new Date(); return { year: n.getFullYear(), month: n.getMonth() } })
  const [showModal, setShowModal]   = useState(false)
  const [pendingEvents, setPendingEvents] = useState([])
  const [dayModal, setDayModal] = useState(null)   // null | { date, mode: 'pick'|'bike'|'gym'|'event'|'plan' }
  const { userWorkouts, updateWorkouts, addWorkout, removeWorkout, replaceWorkout } = useUserWorkouts()
  const [sessionOverrides, setSessionOverrides] = useState({}) // { dateStr: { ...override fields } }
  const [copiedItem, setCopiedItem] = useState(null) // item copied for paste to another day
  // Pre-populate with all race IDs present at mount so removals are detected after reload
  const syncedRaceIdsRef = useRef(new Set((seasonData?.races ?? []).map(r => r.id).filter(Boolean)))

  // Sync races added/removed via "View My Season" into the calendar grid
  useEffect(() => {
    const races = seasonData?.races ?? []
    const raceIds = new Set(races.map(r => r.id).filter(Boolean))
    updateWorkouts(prev => {
      let changed = false
      const next = { ...prev }
      // Add new races not yet in calendar
      for (const r of races) {
        if (!r.date || !r.id || syncedRaceIdsRef.current.has(r.id)) continue
        const dayItems = next[r.date] ?? []
        syncedRaceIdsRef.current.add(r.id)
        if (dayItems.some(w => w.id === r.id)) continue
        next[r.date] = [...dayItems, { id: r.id, type: 'event', name: r.name, eventType: r.eventType ?? r.distance, priority: r.priority, location: r.location, url: r.url }]
        changed = true
      }
      // Remove races deleted from seasonData
      for (const syncedId of [...syncedRaceIdsRef.current]) {
        if (raceIds.has(syncedId)) continue
        for (const dateStr of Object.keys(next)) {
          const filtered = (next[dateStr] ?? []).filter(w => !(w.id === syncedId && w.type === 'event'))
          if (filtered.length !== (next[dateStr] ?? []).length) {
            next[dateStr] = filtered
            if (next[dateStr].length === 0) delete next[dateStr]
            changed = true
          }
        }
        syncedRaceIdsRef.current.delete(syncedId)
      }
      if (!changed) return prev
      return next
    })
  }, [seasonData?.races, updateWorkouts])

  function handleUpdateSession(dateStr, updates) {
    setSessionOverrides(prev => ({ ...prev, [dateStr]: { ...(prev[dateStr] ?? {}), ...updates } }))
  }

  function handleSaveWorkout(dateStr, workout) {
    const id = Date.now()
    addWorkout(dateStr, { id, ...workout })
    if (workout.type === 'event') {
      onAddCalendarEvent?.({ id, date: dateStr, name: workout.name, eventType: workout.eventType, priority: workout.priority, location: workout.location, url: workout.url ?? null, registered: false })
    }
  }
  function handleRemoveWorkout(dateStr, workoutId) {
    const removed = userWorkouts[dateStr]?.find(w => w.id === workoutId)
    removeWorkout(dateStr, workoutId)
    if (removed?.type === 'event') onRemoveCalendarEvent?.(workoutId)
  }
  function handleUpdateWorkout(dateStr, updatedWorkout) {
    replaceWorkout(dateStr, updatedWorkout)
  }

  useImperativeHandle(ref, () => ({
    addWorkoutToToday: (workout) => handleSaveWorkout(TODAY, workout),
  }))

  const allEvents = [...LIFE_EVENTS, ...pendingEvents]

  // ── Scroll state (lifted from MonthView) ───────────────────────────────────
  const scrollRef    = useRef(null)
  const dividerRefs  = useRef({})
  const todayRowRef  = useRef(null)
  const [displayYear,  setDisplayYear]  = useState(currentMonth.year)
  const [displayMonth, setDisplayMonth] = useState(currentMonth.month)

  const getRelativeTop = el => {
    const scroller = scrollRef.current
    return scroller.scrollTop + el.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  }

  useEffect(() => {
    const el = todayRowRef.current
    if (el && scrollRef.current) scrollRef.current.scrollTop = getRelativeTop(el) - 8
  }, [])

  useEffect(() => {
    const root = scrollRef.current
    if (!root) return
    const obs = new IntersectionObserver(
      entries => entries.forEach(e => {
        if (e.isIntersecting) {
          const [y, m] = e.target.dataset.monthKey.split('-').map(Number)
          setDisplayYear(y); setDisplayMonth(m)
        }
      }),
      { root, threshold: 0, rootMargin: '0px 0px -88% 0px' }
    )
    Object.values(dividerRefs.current).forEach(el => el && obs.observe(el))
    return () => obs.disconnect()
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
      totalDuration: fmtSecs(totalSecs),
      totalDist: totalDist.toFixed(1),
      primary: sorted[0],
      all: sorted,
    }
  }

  // Week view derived state

  function handleDaySelect(dateStr) {
    const hasUserItems = (userWorkouts[dateStr]?.length ?? 0) > 0
    const hasPlanned = !!TRAINING_PLAN[dateStr] && !sessionOverrides[dateStr]?.skipped
    if (!hasUserItems && !hasPlanned) return
    setDayModal({ date: dateStr, mode: 'pick', addMode: false })
  }

  function handleDayAdd(dateStr) {
    setDayModal({ date: dateStr, mode: 'pick', addMode: true })
  }

  function handleDaySelectItem(dateStr, itemId) {
    const item = userWorkouts[dateStr]?.find(w => w.id === itemId)
    if (item?.type === 'bike') {
      setDayModal({ date: dateStr, mode: 'edit_bike', addMode: false, selectedItemId: itemId })
    } else {
      setDayModal({ date: dateStr, mode: 'pick', addMode: false, selectedItemId: itemId })
    }
  }

  return (
    <div className="h-full flex flex-col">

      {/* Calendar card — fills all available height */}
      <div className="flex-1 overflow-hidden flex flex-col rounded-2xl"
        style={{ backgroundColor: '#FFFFFF', border: 'var(--border)', boxShadow: '0 1px 6px rgba(15,31,28,0.07)' }}>

      {/* ── FROZEN: everything above the day grid ── */}
      <div className="shrink-0">

        {/* Month nav — centered */}
        <div className="flex items-center justify-center gap-2 py-1.5" style={{ borderBottom: 'var(--border)' }}>
          <button onClick={() => jumpMonth(-1)}
            className="w-6 h-6 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>‹</button>
          <p className="font-semibold text-sm w-28 text-center">{MONTH_NAMES[displayMonth]} {displayYear}</p>
          <button onClick={() => jumpMonth(1)}
            className="w-6 h-6 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>›</button>
        </div>

        {/* Day-of-week headers */}
        <div className="flex items-stretch" style={{ borderBottom: '1px solid rgba(15,31,28,0.20)' }}>
          <div className="grid flex-1" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {DAY_NAMES.map(d => (
              <div key={d} className="text-center text-xs font-semibold uppercase tracking-wide py-2"
                style={{ color: 'var(--color-text-muted)', borderRight: '1px solid rgba(15,31,28,0.20)' }}>{d}</div>
            ))}
          </div>
          <div className="text-center text-xs font-semibold uppercase tracking-wide py-2 flex items-center justify-center"
            style={{ width: 112, color: 'var(--color-text-muted)', backgroundColor: 'rgba(15,31,28,0.09)' }}>
            Total
          </div>
        </div>
      </div>

      {/* ── SCROLLABLE: month grids ── */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <MonthView
          dividerRefs={dividerRefs}
          todayRowRef={todayRowRef}
          allEvents={allEvents}
          seasonData={seasonData}
          onDaySelect={handleDaySelect}
          onDayAdd={handleDayAdd}
          onDaySelectItem={handleDaySelectItem}
          onRemoveItem={handleRemoveWorkout}
          onCopyItem={item => setCopiedItem(item)}
          onSkipSession={dateStr => handleUpdateSession(dateStr, { skipped: true })}
          onPasteToDay={dateStr => { if (copiedItem) { const { id, ...rest } = copiedItem; handleSaveWorkout(dateStr, rest); setCopiedItem(null) } }}
          copiedItem={copiedItem}
          getDaySummary={getDaySummary}
          userWorkouts={userWorkouts}
          sessionOverrides={sessionOverrides}
          scheduleBlocks={scheduleBlocks}
          onActivitySelect={onActivitySelect}
          onFitUpload={onFitUpload}
          athleteFtp={athleteFtp}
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
          dayWorkouts={userWorkouts[dayModal.date] ?? []}
          onRemoveWorkout={id => handleRemoveWorkout(dayModal.date, id)}
          onUpdateWorkout={w => handleUpdateWorkout(dayModal.date, w)}
          plannedSession={TRAINING_PLAN[dayModal.date] ?? null}
          sessionOverride={sessionOverrides[dayModal.date] ?? null}
          onUpdateSession={updates => handleUpdateSession(dayModal.date, updates)}
          addMode={dayModal.addMode ?? true}
          selectedItemId={dayModal.selectedItemId ?? null}
          copiedItem={copiedItem}
          onCopyItem={item => setCopiedItem(item)}
          onPasteItem={() => { if (copiedItem) { const { id, ...rest } = copiedItem; handleSaveWorkout(dayModal.date, rest) } }}
          seasonRaces={seasonData?.races ?? []}
        />
      )}

      {showModal && (
        <LifeEventModal
          onClose={() => setShowModal(false)}
          onConfirm={evt => { setPendingEvents(prev => [...prev, evt]); setShowModal(false) }}
        />
      )}

      </div>
    </div>
  )
})

export default WeeklyCalendar

// ─── Months range (static, centered on today June 2026) ─────────────────────

const MONTHS_RANGE = (() => {
  const result = []
  for (let offset = -3; offset <= 14; offset++) {
    let y = 2026, m = 5 + offset
    while (m > 11) { m -= 12; y++ }
    while (m < 0)  { m += 12; y-- }
    result.push({ year: y, month: m, key: `${y}-${m}` })
  }
  return result
})()

// ─── Month view (continuous scroll) ──────────────────────────────────────────

// MonthView renders only the scrollable grid content — nav/headers live in WeeklyCalendar
function MonthView({ dividerRefs, todayRowRef, seasonData, onDaySelect, onDayAdd, onDaySelectItem, onRemoveItem, onCopyItem, onSkipSession, onPasteToDay, getDaySummary, userWorkouts, sessionOverrides, copiedItem, scheduleBlocks = [], onActivitySelect, onFitUpload, athleteFtp = 260 }) {
  const today = TODAY
  const races = seasonData?.races ?? []
  const [contextMenu, setContextMenu] = useState(null)
  const [uploadingDate,   setUploadingDate]   = useState(null)
  const [uploadErrorDate, setUploadErrorDate] = useState(null)
  const fileInputRef   = useRef(null)
  const pendingDateRef = useRef(null)

  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [contextMenu])

  // Generate all complete Mon–Sun weeks covering the full MONTHS_RANGE
  const allWeeks = (() => {
    const first = MONTHS_RANGE[0]
    const last  = MONTHS_RANGE[MONTHS_RANGE.length - 1]
    const start = new Date(first.year, first.month, 1)
    // rewind to the Monday of that week
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    const end = new Date(last.year, last.month + 1, 0) // last day of last month
    const weeks = []
    const cur = new Date(start)
    while (cur <= end) {
      const week = []
      for (let i = 0; i < 7; i++) { week.push(new Date(cur)); cur.setDate(cur.getDate() + 1) }
      weeks.push(week)
    }
    return weeks
  })()

  return (
    <div>
        {allWeeks.map((weekDays, wi) => {
          // Month labels: insert above any week that contains a 1st-of-month
          const monthStarts = weekDays.filter(d => d.getDate() === 1)

          const userBikeMins = weekDays.reduce((s, d) => {
            const wos = userWorkouts[isoDate(d)] ?? []
            return s + wos.filter(w => w.type === 'bike').reduce((t, w) => t + (w.totalMin ?? 0), 0)
          }, 0)
          const userWorkoutTSS = weekDays.reduce((s, d) => {
            const wos = userWorkouts[isoDate(d)] ?? []
            return s + wos.reduce((t, w) => t + (w.tss ?? 0), 0)
          }, 0)
          const planTSS  = weekDays.reduce((s, d) => { const ses = TRAINING_PLAN[isoDate(d)]; return s + (ses?.tss ?? 0) }, 0) + userWorkoutTSS
          const planSecs = userBikeMins > 0 ? userBikeMins * 60 : weekDays.reduce((s, d) => { const ses = TRAINING_PLAN[isoDate(d)]; return s + (ses ? parsePlanSecs(ses.duration) : 0) }, 0)
          const actTSS   = weekDays.reduce((s, d) => { const a = getDaySummary(isoDate(d)); return s + (a?.totalTSS ?? 0) }, 0)
          const weekActSecs = weekDays.reduce((s, d) => { const a = getDaySummary(isoDate(d)); return s + (a ? parsePlanSecs(a.totalDuration) : 0) }, 0)
          const actSecs  = weekActSecs > 0 ? weekActSecs : userBikeMins * 60
          const actMiles = weekDays.reduce((s, d) => { const a = getDaySummary(isoDate(d)); return s + parseFloat(a?.totalDist ?? 0) }, 0)

          const isThisWeek = weekDays.some(d => isoDate(d) === today)
          // Primary month = month of Wednesday (middle of week)
          const primaryMonth = weekDays[2].getMonth()
          const primaryYear  = weekDays[2].getFullYear()

          return (
            <div key={wi}>
              {/* Invisible sentinels for IntersectionObserver — keeps ‹ Month Year › header in sync */}
              {monthStarts.map(d => {
                const my = d.getFullYear(), mm = d.getMonth(), key = `${my}-${mm}`
                return <div key={key} ref={el => { dividerRefs.current[key] = el }} data-month-key={key} style={{ height: 0 }} />
              })}
              <div ref={isThisWeek ? todayRowRef : null} className="flex"
                style={{ borderBottom: '1px solid rgba(15,31,28,0.20)', borderTop: wi === 0 ? '1px solid rgba(15,31,28,0.20)' : 'none' }}>
                <div className="grid flex-1" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                {weekDays.map((date) => {
                  const dateStr = isoDate(date)
                  const session = TRAINING_PLAN[dateStr]
                  const actDay  = getDaySummary(dateStr)
                  const isToday = dateStr === today
                  const race    = races.find(r => r.date === dateStr && !r.id)
                  const isSecondaryMonth = date.getMonth() !== primaryMonth || date.getFullYear() !== primaryYear
                  return (
                          <button
                            key={dateStr}
                            onClick={() => copiedItem ? onPasteToDay(dateStr) : onDaySelect(dateStr)}
                            className="relative flex flex-col text-left transition-colors group"
                            style={{
                              backgroundColor: copiedItem ? 'rgba(0,200,150,0.05)' : isToday ? 'rgba(255,45,120,0.04)' : isSecondaryMonth ? 'rgba(15,31,28,0.025)' : '#FFFFFF',
                              borderRight: '1px solid rgba(15,31,28,0.20)',
                              padding: '10px 10px 26px 10px',
                              minHeight: '140px',
                              cursor: copiedItem ? 'copy' : 'pointer',
                              overflow: 'hidden',
                            }}
                          >
                            {/* Date + readiness badge + activity tick */}
                            {(() => {
                              return (
                                <div className="flex items-center justify-between w-full mb-1.5">
                                  <span className={`data-value text-sm font-bold${isToday ? ' w-6 h-6 rounded-full flex items-center justify-center text-white text-xs' : ''}`}
                                    style={{ backgroundColor: isToday ? '#FF2D78' : 'transparent', color: isToday ? '#FFFFFF' : 'var(--color-text-muted)' }}>
                                    {date.getDate()}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {actDay && !race && (
                                      <span className="text-[10px] font-bold" style={{ color: '#00A87E' }}>✓</span>
                                    )}
                                    {/* FIT upload — past/today only, appears on hover */}
                                    {dateStr <= TODAY && onFitUpload && (
                                      <div
                                        role="button"
                                        tabIndex={0}
                                        className={`flex items-center justify-center rounded transition-opacity${uploadingDate === dateStr ? '' : ' opacity-0 group-hover:opacity-100'}`}
                                        style={{ width: 16, height: 16, background: 'transparent', padding: 0, border: 'none', cursor: uploadingDate === dateStr ? 'default' : 'pointer' }}
                                        title="Upload .fit file for this day"
                                        onClick={e => {
                                          e.stopPropagation()
                                          if (uploadingDate) return
                                          pendingDateRef.current = dateStr
                                          fileInputRef.current?.click()
                                        }}
                                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); if (!uploadingDate) { pendingDateRef.current = dateStr; fileInputRef.current?.click() } } }}
                                      >
                                        {uploadingDate === dateStr
                                          ? <span style={{ fontSize: 8, color: 'var(--color-text-muted)' }}>…</span>
                                          : <UploadIcon size={10} color={uploadErrorDate === dateStr ? '#E85555' : 'var(--color-text-muted)'} />
                                        }
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )
                            })()}

                            {/* Race — its own mini-box */}
                            {race && (
                              <div className="rounded-lg px-2 py-1.5 mb-1" style={{ backgroundColor: 'rgba(255,45,120,0.06)', border: '0.5px solid rgba(255,45,120,0.2)' }}>
                                <p className="text-xs font-semibold truncate" style={{ color: race.priority === 'A race' ? '#CC1A5C' : '#0A1628' }}>🏁 {race.name}</p>
                              </div>
                            )}

                            {/* Completed activity — mini-box */}
                            {actDay && !race && (
                              <div
                                className="rounded-lg px-2 py-1.5 flex-1 flex flex-col justify-between cursor-pointer"
                                style={{ backgroundColor: 'rgba(0,168,126,0.06)', border: '0.5px solid rgba(0,168,126,0.2)' }}
                                onClick={e => { e.stopPropagation(); onActivitySelect?.(actDay) }}
                              >
                                <p className="text-xs font-semibold leading-tight flex items-center gap-1" style={{ color: 'var(--color-text)' }}>
                                  <SportIcon sport={actDay.primary.sport} size={12} color="#1A2421" />
                                  {actDay.primary.sport}
                                </p>
                                {actDay.totalDuration && (
                                  <p className="data-value text-sm font-bold leading-none mt-1" style={{ color: 'var(--color-text)' }}>{actDay.totalDuration}</p>
                                )}
                                <div className="flex items-center gap-1 mt-1 flex-wrap">
                                  {actDay.totalDist > 0 && (
                                    <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{parseFloat(actDay.totalDist).toFixed(1)} mi</span>
                                  )}
                                  <span className="data-value text-[10px] font-semibold" style={{ color: '#00A87E' }}>{actDay.totalTSS} TSS</span>
                                </div>
                              </div>
                            )}

                            {/* Planned — compact 1-line so user items fit below */}
                            {!actDay && session && !race && !sessionOverrides?.[dateStr]?.skipped && (
                              <div className="rounded-lg px-2 py-1.5 flex items-center justify-between gap-1 cursor-pointer" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: '0.5px solid rgba(15,31,28,0.12)' }}
                                onClick={e => { e.stopPropagation(); onDaySelect(dateStr) }}
                                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ dateStr, itemId: '__planned__', label: session.type, x: e.clientX, y: e.clientY }) }}>
                                <p className="text-xs font-semibold leading-none truncate" style={{ color: 'var(--color-text)' }}>{session.type}</p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{session.duration}</span>
                                  {session?.adjusted && <span className="text-[9px]" style={{ color: '#B87000' }}>⚡</span>}
                                </div>
                              </div>
                            )}

                            {/* Schedule blocks — today from props, past days from localStorage */}
                            {(() => {
                              const BLK_COLOR = { work: '#1B6FD8', family: '#E86D2E', school: '#A78BFA', social: '#F5A623', other: '#94A3B8' }
                              let blks = []
                              if (isToday) {
                                blks = scheduleBlocks
                              } else {
                                try {
                                  const saved = JSON.parse(localStorage.getItem(`ciq_readiness_${dateStr}`) ?? '{}')
                                  if (saved.hasCheckedIn && saved.blocks?.length) blks = saved.blocks
                                } catch { /* ignore */ }
                              }
                              if (!blks.length) return null
                              return (
                                <div className="flex flex-wrap gap-1 mb-1">
                                  {blks.map((blk, bi) => {
                                    const blkColor = BLK_COLOR[blk.type] ?? '#637068'
                                    return (
                                      <span key={blk.id ?? bi} className="text-[9px] font-medium px-1.5 py-0.5 rounded"
                                        style={{ backgroundColor: `${blkColor}14`, color: blkColor }}>
                                        {blk.label || blk.type}
                                      </span>
                                    )
                                  })}
                                </div>
                              )
                            })()}

                            {/* User-added items — each in its own mini-box */}
                            {(userWorkouts[dateStr] ?? []).map((w, wi2) => {
                              const color  = ITEM_TYPE_COLOR[w.type] ?? '#00C896'
                              const bg     = w.type === 'gym'   ? 'rgba(167,139,250,0.08)'
                                           : w.type === 'event' ? 'rgba(255,45,120,0.06)'
                                           : w.type === 'plan'  ? 'rgba(245,158,11,0.08)'
                                           : 'rgba(0,200,150,0.06)'
                              const border = w.type === 'gym'   ? 'rgba(167,139,250,0.25)'
                                           : w.type === 'event' ? 'rgba(255,45,120,0.2)'
                                           : w.type === 'plan'  ? 'rgba(245,158,11,0.3)'
                                           : 'rgba(0,200,150,0.2)'
                              const label = w.name || (w.type === 'gym' ? 'Gym' : w.type === 'event' ? 'Event' : w.type === 'plan' ? 'Life Event' : 'Ride')
                              return (
                                <div key={wi2} className="rounded-lg px-2 py-1.5 mt-1 cursor-pointer"
                                  style={{ backgroundColor: bg, border: `0.5px solid ${border}` }}
                                  onClick={e => { e.stopPropagation(); onDaySelectItem(dateStr, w.id) }}
                                  onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ dateStr, itemId: w.id, item: w, label, x: e.clientX, y: e.clientY }) }}>
                                  <div className="flex items-center gap-1.5">
                                    <SportIcon type={w.type} size={12} color={color} />
                                    <span className="text-xs font-medium truncate" style={{ color }}>{label}</span>
                                  </div>
                                  {w.tss > 0 && (
                                    <p className="data-value text-[10px] font-semibold mt-0.5" style={{ color }}>~{w.tss} TSS</p>
                                  )}
                                </div>
                              )
                            })}

                            {/* Hover + add button */}
                            <div
                              className="absolute bottom-1.5 left-0 right-0 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={e => { e.stopPropagation(); onDayAdd(dateStr) }}
                              title="Add to this day"
                            >
                              <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold leading-none"
                                style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>
                                +
                              </span>
                            </div>
                          </button>
                        )
                      })}
                      </div>

                      {/* Week total */}
                      <div className="flex flex-col justify-center gap-3" style={{ width: 112, paddingLeft: 12, backgroundColor: 'rgba(15,31,28,0.09)' }}>
                        {(planTSS > 0 || actTSS > 0 || userBikeMins > 0) && (
                          <>
                            <div>
                              <p className="text-[10px] uppercase tracking-wide mb-1" style={{ color: 'var(--color-text-muted)', letterSpacing: '0.06em' }}>Plan</p>
                              {planSecs > 0 ? (
                                <>
                                  {planTSS > 0 && (
                                    <div className="flex items-baseline gap-0.5">
                                      <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{planTSS}</span>
                                      <span className="text-[10px] uppercase" style={{ color: 'var(--color-text-muted)' }}>TSS</span>
                                    </div>
                                  )}
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{(planSecs / 3600).toFixed(1)}</span>
                                    <span className="text-[10px] uppercase" style={{ color: 'var(--color-text-muted)' }}>h</span>
                                  </div>
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text-muted)' }}>—</span>
                                    <span className="text-[10px] uppercase" style={{ color: 'var(--color-text-muted)' }}>mi</span>
                                  </div>
                                </>
                              ) : (
                                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>—</span>
                              )}
                            </div>
                            <div>
                              <p className="text-[10px] uppercase tracking-wide mb-1" style={{ color: 'var(--color-text-muted)', letterSpacing: '0.06em' }}>Actual</p>
                              {actSecs > 0 ? (
                                <>
                                  {actTSS > 0 && (
                                    <div className="flex items-baseline gap-0.5">
                                      <span className="data-value text-sm font-bold" style={{ color: '#00A87E' }}>{actTSS}</span>
                                      <span className="text-[10px] uppercase" style={{ color: 'rgba(0,168,126,0.6)' }}>TSS</span>
                                    </div>
                                  )}
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: '#00A87E' }}>{(actSecs / 3600).toFixed(1)}</span>
                                    <span className="text-[10px] uppercase" style={{ color: 'rgba(0,168,126,0.6)' }}>h</span>
                                  </div>
                                  <div className="flex items-baseline gap-0.5">
                                    {actMiles > 0 ? (
                                      <span className="data-value text-sm font-bold" style={{ color: '#00A87E' }}>{actMiles.toFixed(0)}</span>
                                    ) : (
                                      <span className="data-value text-sm font-bold" style={{ color: 'rgba(0,168,126,0.4)' }}>—</span>
                                    )}
                                    <span className="text-[10px] uppercase" style={{ color: 'rgba(0,168,126,0.6)' }}>mi</span>
                                  </div>
                                </>
                              ) : (
                                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>—</span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
              </div>
            )
          })}

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          className="fixed z-[200] rounded-xl overflow-hidden"
          style={{ top: contextMenu.y, left: contextMenu.x, backgroundColor: '#FFFFFF', boxShadow: '0 4px 20px rgba(15,31,28,0.18)', border: 'var(--border)', minWidth: 160 }}
          onClick={e => e.stopPropagation()}
        >
          <div className="px-3 py-2" style={{ borderBottom: 'var(--border)' }}>
            <p className="text-[10px] uppercase tracking-wide font-semibold" style={{ color: 'var(--color-text-muted)' }}>{contextMenu.label}</p>
          </div>
          {contextMenu.itemId !== '__planned__' && (
            <button
              className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
              style={{ color: 'var(--color-text)' }}
              onClick={() => { onCopyItem(contextMenu.item); setContextMenu(null) }}
            >
              ⎘ Copy to another day
            </button>
          )}
          <button
            className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
            style={{ color: '#e05252', borderTop: contextMenu.itemId !== '__planned__' ? 'var(--border)' : 'none' }}
            onClick={() => {
              if (contextMenu.itemId === '__planned__') {
                onSkipSession(contextMenu.dateStr)
              } else {
                onRemoveItem(contextMenu.dateStr, contextMenu.itemId)
              }
              setContextMenu(null)
            }}
          >
            ✕ Delete
          </button>
        </div>
      )}

      {/* Hidden file input — one per MonthView, triggered by per-cell upload buttons */}
      {onFitUpload && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".fit"
          style={{ display: 'none' }}
          onChange={async e => {
            const file    = e.target.files?.[0]
            const dateStr = pendingDateRef.current
            e.target.value = ''
            if (!file || !dateStr) return
            setUploadingDate(dateStr)
            setUploadErrorDate(null)
            try {
              const { activity } = await uploadFitFile(file, athleteFtp)
              onFitUpload(activity)
            } catch (err) {
              console.error('FIT upload failed:', err.message)
              setUploadErrorDate(dateStr)
              setTimeout(() => setUploadErrorDate(null), 3000)
            } finally {
              setUploadingDate(null)
              pendingDateRef.current = null
            }
          }}
        />
      )}
    </div>
  )
}


// ─── Day Add Modal ────────────────────────────────────────────────────────────

const ITEM_TYPE_COLOR = { bike: '#3897D4', gym: '#A78BFA', event: '#FF2D78', plan: '#F59E0B' }
const ITEM_TYPE_ICON  = { bike: '🚴', gym: '🏋️', event: '🏁', plan: '📅' }

function DayAddModal({ date, mode, onSetMode, onSave, onClose, athleteFtp, dayWorkouts = [], onRemoveWorkout, onUpdateWorkout, plannedSession = null, sessionOverride = null, onUpdateSession, addMode = true, selectedItemId = null, onCopyItem, seasonRaces = [] }) {
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [editBikeItem, setEditBikeItem] = useState(null)
  const [editGymItem, setEditGymItem] = useState(null)
  const [modalContextMenu, setModalContextMenu] = useState(null)

  useEffect(() => {
    if (!modalContextMenu) return
    const close = () => setModalContextMenu(null)
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [modalContextMenu])

  // Merge base plan with any user overrides
  const effectiveSession = plannedSession ? { ...plannedSession, ...(sessionOverride ?? {}) } : null

  function startEdit(w) { setEditingId(w.id); setEditDraft({ ...w }) }
  function cancelEdit() { setEditingId(null); setEditDraft(null) }
  function saveEdit() { onUpdateWorkout(editDraft); setEditingId(null); setEditDraft(null) }

  const d = new Date(date + 'T00:00:00')
  const label = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  const isBike = mode === 'bike' || mode === 'edit_plan' || mode === 'edit_bike'
  const isGym  = mode === 'gym' || mode === 'edit_gym'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ backgroundColor: 'rgba(15,31,28,0.45)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full rounded-t-2xl sm:rounded-2xl"
        style={{
          backgroundColor: '#FFFFFF',
          boxShadow: '0 20px 60px rgba(15,31,28,0.25)',
          maxWidth: isBike ? 680 : isGym ? 480 : 400,
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            {mode !== 'pick' && (
              <button onClick={() => onSetMode('pick')}
                className="text-xs flex items-center gap-1 pr-3"
                style={{ color: 'var(--color-text-muted)', borderRight: 'var(--border)' }}>
                ← Back
              </button>
            )}
            <p className="font-semibold text-sm">{label}</p>
          </div>
          <button onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
            style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
        </div>

        {/* Pick mode — existing items + three add options */}
        {mode === 'pick' && (
          <div className="p-5">

            {/* Existing user-added items for this day */}
            {dayWorkouts.length > 0 && !addMode && (
              <div className="mb-5">
                {!selectedItemId && <p className="section-title mb-3">On this day</p>}
                <div className="space-y-2">
                  {dayWorkouts.filter(w => !selectedItemId || w.id === selectedItemId).map(w => {
                    const color = ITEM_TYPE_COLOR[w.type] ?? '#637068'
                    const displayName = w.name || (w.type === 'bike' ? 'Bike Workout' : w.type === 'gym' ? 'Gym / Strength' : 'Event')
                    const isEditing = editingId === w.id
                    return (
                      <div key={w.id} className="rounded-xl overflow-hidden"
                        style={{ border: isEditing ? `1.5px solid ${color}` : 'var(--border)', backgroundColor: 'rgba(15,31,28,0.02)' }}
                        onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setModalContextMenu({ itemId: w.id, x: e.clientX, y: e.clientY }) }}>

                        {/* Header row — always visible */}
                        <div className="flex items-center gap-3 px-3 py-2.5">
                          <span className="text-sm">{ITEM_TYPE_ICON[w.type] ?? '📌'}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>{displayName}</p>
                            {w.type === 'gym' && !isEditing && (
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                {w.duration ? `${w.duration} min` : ''}
                                {w.blocks?.length > 0 && ` · ${w.blocks.length} block${w.blocks.length !== 1 ? 's' : ''}`}
                              </p>
                            )}
                            {w.type === 'event' && w.eventType && !isEditing && <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{w.eventType} · {w.priority}</p>}
                            {w.type === 'plan' && !isEditing && <p className="text-[10px]" style={{ color: '#B45309' }}>Appears in today&apos;s schedule</p>}
                          </div>
                          {!isEditing && (
                            <div className="flex items-center gap-2">
                              <button className="text-[10px] font-medium px-2 py-1 rounded-lg"
                                style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}
                                onClick={() => {
                                  if (w.type === 'bike') { setEditBikeItem(w); onSetMode('edit_bike') }
                                  else if (w.type === 'gym') { setEditGymItem(w); onSetMode('edit_gym') }
                                  else startEdit(w)
                                }}>Edit</button>
                              <button className="text-[10px] font-medium px-2 py-1 rounded-lg"
                                style={{ backgroundColor: 'rgba(224,82,82,0.08)', color: '#e05252' }}
                                onClick={() => onRemoveWorkout(w.id)}>Delete</button>
                            </div>
                          )}
                        </div>

                        {/* Expanded detail view — shown when this specific item is selected */}
                        {selectedItemId && !isEditing && (w.notes || w.location || w.type === 'bike') && (
                          <div className="px-3 pb-3" style={{ borderTop: '0.5px solid rgba(15,31,28,0.08)' }}>
                            {w.type === 'gym' && (
                              w.blocks?.length > 0 ? (
                                <div className="mt-2 space-y-2.5">
                                  {w.blocks.map((block, bi) => (
                                    block.type === 'single' ? (
                                      <div key={block.id}>
                                        <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: GYM_ACCENT }}>{block.exercise?.name || 'Exercise'}</p>
                                        {(block.exercise?.sets ?? []).map((s, si) => (
                                          <p key={s.id} className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                            Set {si + 1}: {s.reps} reps{s.weight ? ` × ${s.weight} lbs` : ''}
                                          </p>
                                        ))}
                                      </div>
                                    ) : (
                                      <div key={block.id}>
                                        <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: GYM_ACCENT }}>
                                          Superset {bi + 1}
                                        </p>
                                        {(block.exercises ?? []).map((ex, ei) => (
                                          <div key={ex.id} className={ei > 0 ? 'mt-1.5' : ''}>
                                            <p className="text-[10px] font-semibold" style={{ color: 'var(--color-text)' }}>{ex.name || 'Exercise'}</p>
                                            {(ex.sets ?? []).map((s, si) => (
                                              <p key={s.id} className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                                Set {si + 1}: {s.reps} reps{s.weight ? ` × ${s.weight} lbs` : ''}
                                              </p>
                                            ))}
                                          </div>
                                        ))}
                                      </div>
                                    )
                                  ))}
                                </div>
                              ) : w.notes ? (
                                <p className="text-xs mt-2 leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>{w.notes}</p>
                              ) : null
                            )}
                            {w.type === 'event' && (
                              <div className="mt-2 space-y-1">
                                {w.location && <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>📍 {w.location}</p>}
                              </div>
                            )}
                            {w.type === 'bike' && (
                              <p className="text-[10px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Tap Edit to open the full workout builder.</p>
                            )}
                          </div>
                        )}

                        {/* Edit form */}
                        {isEditing && editDraft && (
                          <div className="px-3 pb-3" style={{ borderTop: `0.5px solid ${color}33` }}>
                            {w.type === 'bike' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                                <div>
                                  <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Notes</label>
                                  <textarea className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none resize-none" rows={2} style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                    value={editDraft.notes || ''} onChange={e => setEditDraft({ ...editDraft, notes: e.target.value })} />
                                </div>
                              </div>
                            )}
                            {w.type === 'gym' && (
                              <div className="pt-2">
                                <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
                                  Use the Edit button above to open the full workout builder.
                                </p>
                              </div>
                            )}
                            {w.type === 'plan' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                              </div>
                            )}
                            {w.type === 'event' && (
                              <div className="space-y-2 pt-2">
                                <div>
                                  <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Name</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                    value={editDraft.name || ''} onChange={e => setEditDraft({ ...editDraft, name: e.target.value })} />
                                </div>
                                <div>
                                  <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Location</label>
                                  <input className="w-full text-xs rounded-lg px-2.5 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                    value={editDraft.location || ''} onChange={e => setEditDraft({ ...editDraft, location: e.target.value })} />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Type</label>
                                    <select className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                      value={editDraft.eventType || ''} onChange={e => setEditDraft({ ...editDraft, eventType: e.target.value })}>
                                      {['Road Race','Gran Fondo','Time Trial','Criterium','Cyclocross','Gravel','Triathlon','Other'].map(t => <option key={t}>{t}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[10px] uppercase tracking-wide mb-1 block" style={{ color: 'var(--color-text-muted)' }}>Priority</label>
                                    <select className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}
                                      value={editDraft.priority || ''} onChange={e => setEditDraft({ ...editDraft, priority: e.target.value })}>
                                      {['A Race','B Race','C Race','Training'].map(p => <option key={p}>{p}</option>)}
                                    </select>
                                  </div>
                                </div>
                              </div>
                            )}
                            <div className="flex gap-2 mt-3">
                              <button className="flex-1 text-xs font-semibold py-1.5 rounded-lg"
                                style={{ backgroundColor: 'var(--color-accent)', color: 'var(--color-header)' }}
                                onClick={saveEdit}>Save</button>
                              <button className="flex-1 text-xs font-medium py-1.5 rounded-lg"
                                style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}
                                onClick={cancelEdit}>Cancel</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Planned session view — shown when opening a day with a plan (and not skipped) */}
            {!addMode && effectiveSession && !effectiveSession.skipped && (
              <div className={dayWorkouts.length > 0 ? 'mt-4' : ''}>
                {dayWorkouts.length > 0 && <p className="section-title mb-3">Planned</p>}
                <div className="rounded-xl overflow-hidden" style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.02)' }}>
                  <div className="flex items-center gap-3 px-3 py-2.5">
                    <span className="text-sm">📋</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate" style={{ color: 'var(--color-text)' }}>{effectiveSession.type}</p>
                      <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                        {effectiveSession.duration}{effectiveSession.tss ? ` · ${effectiveSession.tss} TSS` : ''}
                        {effectiveSession.adjusted && <span style={{ color: '#B87000' }}> ⚡ Adjusted</span>}
                      </p>
                    </div>
                    <button className="text-[10px] font-medium px-2 py-1 rounded-lg"
                      style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}
                      onClick={() => onSetMode('edit_plan')}>Edit</button>
                  </div>
                </div>
              </div>
            )}

            {addMode && (
              <>
                <p className="section-title mb-3">What would you like to add?</p>
                <div className="space-y-2.5">
                  <button onClick={() => onSetMode('bike')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid #0A1628', backgroundColor: '#FFFFFF' }}>
                    <span className="text-base">🚴</span>
                    <div>
                      <p className="font-semibold text-sm">Bike Workout</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Opens the workout builder</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('gym')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid #0A1628', backgroundColor: '#FFFFFF' }}>
                    <span className="text-base">🏋️</span>
                    <div>
                      <p className="font-semibold text-sm">Gym / Strength</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Log a strength session</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('event')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid #0A1628', backgroundColor: '#FFFFFF' }}>
                    <span className="text-base">🏁</span>
                    <div>
                      <p className="font-semibold text-sm">New Event</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Add a race or event</p>
                    </div>
                  </button>
                  <button onClick={() => onSetMode('plan')}
                    className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left"
                    style={{ border: '1px solid #0A1628', backgroundColor: '#FFFFFF' }}>
                    <span className="text-base">📅</span>
                    <div>
                      <p className="font-semibold text-sm">Life Event</p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Travel, vacation, schedule block</p>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Bike: WorkoutBuilder inside modal — parent onSave handles close */}
        {mode === 'bike' && (
          <div className="p-4">
            <WorkoutBuilder
              dateStr={date}
              existing={null}
              ftp={athleteFtp}
              onClose={() => onSetMode('pick')}
              onSave={w => onSave({ ...w, type: 'bike', name: w.name || 'Bike Workout' })}
            />
          </div>
        )}

        {/* Edit planned session via WorkoutBuilder */}
        {mode === 'edit_plan' && effectiveSession && (
          <div className="p-4">
            <WorkoutBuilder
              dateStr={date}
              existing={effectiveSession}
              ftp={athleteFtp}
              onClose={() => onSetMode('pick')}
              onSave={w => { onUpdateSession({ type: w.name || effectiveSession.type }); onSetMode('pick') }}
            />
          </div>
        )}

        {/* Edit user-added bike workout — derive item from selectedItemId so clicking the tile mini-box opens WorkoutBuilder directly */}
        {mode === 'edit_bike' && (() => {
          const bikeItem = editBikeItem ?? dayWorkouts.find(w => w.id === selectedItemId)
          if (!bikeItem) return null
          return (
            <div className="p-4">
              <WorkoutBuilder
                dateStr={date}
                existing={bikeItem}
                ftp={athleteFtp}
                onClose={() => { setEditBikeItem(null); onClose() }}
                onSave={w => { onUpdateWorkout({ ...bikeItem, ...w, id: bikeItem.id, type: 'bike', name: w.name || bikeItem.name }); setEditBikeItem(null); onClose() }}
              />
            </div>
          )
        })()}

        {/* Gym form — add new */}
        {mode === 'gym' && (
          <div className="p-5">
            <GymForm onSave={onSave} onCancel={() => onSetMode('pick')} />
          </div>
        )}

        {/* Gym form — edit existing */}
        {mode === 'edit_gym' && (() => {
          const gymItem = editGymItem ?? dayWorkouts.find(w => w.id === selectedItemId)
          if (!gymItem) return null
          return (
            <div className="p-5">
              <GymForm
                initial={gymItem}
                onSave={updated => {
                  onUpdateWorkout({ ...gymItem, ...updated, id: gymItem.id })
                  setEditGymItem(null)
                  onClose()
                }}
                onCancel={() => { setEditGymItem(null); onSetMode('pick') }}
              />
            </div>
          )
        })()}

        {/* Event form */}
        {mode === 'event' && (
          <div className="p-5">
            <EventForm onSave={onSave} onCancel={() => onSetMode('pick')} seasonRaces={seasonRaces} />
          </div>
        )}

        {mode === 'plan' && (
          <div className="p-5">
            <PlanForm onSave={onSave} onCancel={() => onSetMode('pick')} />
          </div>
        )}
      </div>

      {/* Right-click context menu for modal items */}
      {modalContextMenu && (
        <div
          className="fixed z-[300] rounded-xl overflow-hidden"
          style={{ top: modalContextMenu.y, left: modalContextMenu.x, backgroundColor: '#FFFFFF', boxShadow: '0 4px 20px rgba(15,31,28,0.18)', border: 'var(--border)', minWidth: 160 }}
          onClick={e => e.stopPropagation()}
        >
          <button
            className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
            style={{ color: 'var(--color-text)' }}
            onClick={() => {
              const item = dayWorkouts.find(w => w.id === modalContextMenu.itemId)
              if (item && onCopyItem) onCopyItem(item)
              setModalContextMenu(null)
            }}
          >
            ⎘ Copy to another day
          </button>
          <button
            className="w-full text-left px-3 py-2.5 text-xs font-medium flex items-center gap-2"
            style={{ color: '#e05252', borderTop: 'var(--border)' }}
            onClick={() => { onRemoveWorkout(modalContextMenu.itemId); setModalContextMenu(null) }}
          >
            ✕ Delete
          </button>
        </div>
      )}
    </div>
  )
}

// ─── GymForm ─────────────────────────────────────────────────────────────────

const GYM_ACCENT = '#A78BFA'

function SetRow({ num, set, onUpdate, onRemove, canRemove }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="data-value text-[10px] w-5 text-right shrink-0" style={{ color: 'var(--color-text-muted)' }}>
        {num}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => onUpdate({ ...set, reps: Math.max(1, set.reps - 1) })}
          className="w-5 h-5 rounded-full flex items-center justify-center text-xs"
          style={{ backgroundColor: 'rgba(15,31,28,0.07)', color: 'var(--color-text-muted)' }}>−</button>
        <span className="data-value text-xs font-bold w-5 text-center">{set.reps}</span>
        <button
          onClick={() => onUpdate({ ...set, reps: Math.min(50, set.reps + 1) })}
          className="w-5 h-5 rounded-full flex items-center justify-center text-xs"
          style={{ backgroundColor: 'rgba(15,31,28,0.07)', color: 'var(--color-text)' }}>+</button>
        <span className="text-[10px] ml-0.5 shrink-0" style={{ color: 'var(--color-text-muted)' }}>reps</span>
      </div>
      <input
        type="text"
        inputMode="decimal"
        placeholder="— lbs"
        value={set.weight}
        onChange={e => onUpdate({ ...set, weight: e.target.value })}
        className="data-value text-xs rounded-lg px-2 py-1 outline-none flex-1 min-w-0 text-right"
        style={{ border: 'var(--border)', backgroundColor: '#FFFFFF', color: 'var(--color-text)' }}
      />
      <button
        onClick={onRemove}
        className="w-5 h-5 rounded-full flex items-center justify-center text-xs shrink-0 transition-opacity"
        style={{
          backgroundColor: canRemove ? 'rgba(232,85,85,0.08)' : 'transparent',
          color: canRemove ? '#C94444' : 'transparent',
          cursor: canRemove ? 'pointer' : 'default',
        }}
        disabled={!canRemove}
      >×</button>
    </div>
  )
}

function ExerciseBlock({ exercise, onUpdate }) {
  function updateSet(setId, updated) {
    onUpdate({ ...exercise, sets: exercise.sets.map(s => s.id !== setId ? s : updated) })
  }
  function removeSet(setId) {
    const sets = exercise.sets.filter(s => s.id !== setId)
    if (sets.length === 0) return
    onUpdate({ ...exercise, sets })
  }
  function addSet() {
    const last = exercise.sets[exercise.sets.length - 1]
    onUpdate({ ...exercise, sets: [...exercise.sets, { id: Date.now() + Math.random(), reps: last?.reps ?? 8, weight: last?.weight ?? '' }] })
  }
  return (
    <div className="space-y-0.5">
      <input
        type="text"
        placeholder="Exercise name"
        value={exercise.name}
        onChange={e => onUpdate({ ...exercise, name: e.target.value })}
        className="w-full text-xs font-semibold rounded-lg px-2.5 py-1.5 outline-none"
        style={{ border: 'var(--border)', backgroundColor: '#FFFFFF', color: 'var(--color-text)' }}
      />
      <div className="pl-1">
        {exercise.sets.map((s, i) => (
          <SetRow
            key={s.id}
            num={i + 1}
            set={s}
            onUpdate={updated => updateSet(s.id, updated)}
            onRemove={() => removeSet(s.id)}
            canRemove={exercise.sets.length > 1}
          />
        ))}
        <button
          onClick={addSet}
          className="text-[10px] font-semibold px-2 py-0.5 rounded mt-0.5"
          style={{ color: GYM_ACCENT, backgroundColor: `${GYM_ACCENT}12` }}
        >+ set</button>
      </div>
    </div>
  )
}

function GymForm({ onSave, onCancel, initial = null }) {
  const makeId  = () => Date.now() + Math.random()
  const makeSet = (prev = null) => ({ id: makeId(), reps: prev?.reps ?? 8, weight: prev?.weight ?? '' })
  const makeExercise = (name = '') => ({ id: makeId(), name, sets: [makeSet()] })

  const [sessionName, setSessionName] = useState(initial?.name ?? 'Gym / Strength')
  const [duration, setDuration]       = useState(initial?.duration ?? 60)
  const [blocks, setBlocks]           = useState(initial?.blocks ?? [])

  function addSingleBlock() {
    setBlocks(b => [...b, { id: makeId(), type: 'single', exercise: makeExercise() }])
  }
  function addSupersetBlock() {
    setBlocks(b => [...b, { id: makeId(), type: 'superset', exercises: [makeExercise(), makeExercise()] }])
  }
  function removeBlock(blockId) {
    setBlocks(b => b.filter(x => x.id !== blockId))
  }
  function updateSingleExercise(blockId, updated) {
    setBlocks(b => b.map(x => x.id !== blockId ? x : { ...x, exercise: updated }))
  }
  function updateSupersetExercise(blockId, exId, updated) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      return { ...x, exercises: x.exercises.map(e => e.id !== exId ? e : updated) }
    }))
  }
  function addExerciseToSuperset(blockId) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      return { ...x, exercises: [...x.exercises, makeExercise()] }
    }))
  }
  function removeExerciseFromSuperset(blockId, exId) {
    setBlocks(b => b.map(x => {
      if (x.id !== blockId) return x
      const exercises = x.exercises.filter(e => e.id !== exId)
      return { ...x, exercises: exercises.length ? exercises : [makeExercise()] }
    }))
  }

  const canSave = blocks.length > 0

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <input
          type="text"
          value={sessionName}
          onChange={e => setSessionName(e.target.value)}
          className="flex-1 text-sm font-semibold rounded-lg px-3 py-2 outline-none"
          style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: 'var(--color-text)' }}
          placeholder="Session name"
        />
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={() => setDuration(v => Math.max(15, v - 15))}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs"
            style={{ backgroundColor: 'rgba(15,31,28,0.07)', color: 'var(--color-text-muted)' }}>−</button>
          <span className="data-value text-xs font-bold w-10 text-center">{duration}m</span>
          <button onClick={() => setDuration(v => Math.min(180, v + 15))}
            className="w-6 h-6 rounded-full flex items-center justify-center text-xs"
            style={{ backgroundColor: 'rgba(15,31,28,0.07)', color: 'var(--color-text)' }}>+</button>
        </div>
      </div>

      {/* Workout blocks */}
      {blocks.length > 0 && (
        <div className="space-y-3">
          {blocks.map((block, bi) => (
            <div key={block.id} className="rounded-xl p-3 space-y-2.5"
              style={{ border: `1px solid ${GYM_ACCENT}30`, backgroundColor: `${GYM_ACCENT}06` }}>
              {/* Block header */}
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest" style={{ color: GYM_ACCENT }}>
                  {block.type === 'single' ? `Block ${bi + 1} · Single Set` : `Block ${bi + 1} · Superset`}
                </span>
                <button onClick={() => removeBlock(block.id)}
                  className="text-[10px] px-1.5 py-0.5 rounded"
                  style={{ color: '#C94444', backgroundColor: 'rgba(232,85,85,0.08)' }}>Remove</button>
              </div>

              {block.type === 'single' && (
                <ExerciseBlock
                  exercise={block.exercise}
                  onUpdate={updated => updateSingleExercise(block.id, updated)}
                />
              )}

              {block.type === 'superset' && (
                <div className="space-y-3">
                  {block.exercises.map((ex, ei) => (
                    <div key={ex.id}>
                      {block.exercises.length > 1 && (
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] uppercase tracking-wider font-semibold"
                            style={{ color: 'var(--color-text-muted)' }}>Exercise {ei + 1}</span>
                          <button onClick={() => removeExerciseFromSuperset(block.id, ex.id)}
                            className="text-[10px] px-1 py-0.5 rounded"
                            style={{ color: 'var(--color-text-muted)' }}>✕</button>
                        </div>
                      )}
                      <ExerciseBlock
                        exercise={ex}
                        onUpdate={updated => updateSupersetExercise(block.id, ex.id, updated)}
                      />
                      {ei < block.exercises.length - 1 && (
                        <div className="mt-2.5 mb-1 flex items-center gap-2">
                          <div className="flex-1 h-px" style={{ backgroundColor: `${GYM_ACCENT}25` }} />
                          <span className="text-[9px] font-bold uppercase tracking-widest" style={{ color: `${GYM_ACCENT}80` }}>then</span>
                          <div className="flex-1 h-px" style={{ backgroundColor: `${GYM_ACCENT}25` }} />
                        </div>
                      )}
                    </div>
                  ))}
                  <button onClick={() => addExerciseToSuperset(block.id)}
                    className="text-[10px] font-semibold px-2.5 py-1 rounded-full"
                    style={{ color: GYM_ACCENT, backgroundColor: `${GYM_ACCENT}12` }}>
                    + Add exercise
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add block buttons */}
      <div className="flex gap-2">
        <button onClick={addSingleBlock}
          className="flex-1 py-2 rounded-xl text-xs font-semibold border-2 border-dashed transition-colors"
          style={{ borderColor: `${GYM_ACCENT}40`, color: GYM_ACCENT, backgroundColor: `${GYM_ACCENT}06` }}>
          + Single Set
        </button>
        <button onClick={addSupersetBlock}
          className="flex-1 py-2 rounded-xl text-xs font-semibold border-2 border-dashed transition-colors"
          style={{ borderColor: `${GYM_ACCENT}40`, color: GYM_ACCENT, backgroundColor: `${GYM_ACCENT}06` }}>
          + Superset
        </button>
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-1">
        <button onClick={onCancel}
          className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
        <button
          onClick={() => onSave({ type: 'gym', name: sessionName.trim() || 'Gym / Strength', duration, blocks })}
          disabled={!canSave}
          className="flex-1 py-2.5 rounded-full text-sm font-semibold transition-opacity"
          style={{ backgroundColor: GYM_ACCENT, color: '#fff', opacity: canSave ? 1 : 0.4 }}>
          {initial ? 'Save session' : 'Add session'}
        </button>
      </div>
    </div>
  )
}

// ─── PlanForm ─────────────────────────────────────────────────────────────────

const PLAN_ACCENT   = '#F59E0B'
const PLAN_PRESETS  = ['Travel', 'Vacation', 'Event', 'Rest Day']

function PlanForm({ onSave, onCancel }) {
  const [name, setName] = useState('')
  const canSave = name.trim().length > 0
  return (
    <div className="space-y-4">
      <div>
        <p className="font-semibold text-sm mb-0.5">All-day event</p>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Marks this as an off day — no training recommended.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {PLAN_PRESETS.map(p => (
          <button key={p} onClick={() => setName(p)}
            className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-left transition-all"
            style={{
              backgroundColor: name === p ? PLAN_ACCENT : 'rgba(15,31,28,0.04)',
              border: name === p ? `1.5px solid ${PLAN_ACCENT}` : '1px solid rgba(15,31,28,0.10)',
              color: name === p ? '#fff' : 'var(--color-text)',
            }}>
            <span className="text-base leading-none">
              {p === 'Travel' ? '✈️' : p === 'Vacation' ? '🌴' : p === 'Event' ? '🎉' : '😴'}
            </span>
            <span className="font-semibold text-sm">{p}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 pt-1">
        <button onClick={onCancel}
          className="flex-1 py-2.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
        <button
          onClick={() => { if (canSave) onSave({ type: 'plan', name: name.trim() }) }}
          className="flex-1 py-2.5 rounded-full text-sm font-semibold"
          style={{ backgroundColor: PLAN_ACCENT, color: '#fff', opacity: canSave ? 1 : 0.45 }}>
          Add to calendar
        </button>
      </div>
    </div>
  )
}

// ─── EventForm ────────────────────────────────────────────────────────────────

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY',
  'DC',
]

const BR_REGIONS_CAL = ['Northeast', 'New England', 'Mid Atlantic', 'Southeast', 'South Central', 'Midwest', 'Rocky Mountain', 'Northwest', 'Southwest']

function EventForm({ onSave, onCancel, seasonRaces = [] }) {
  const [tab,       setTab]       = useState('manual')  // 'manual' | 'bikereg'
  const [name,      setName]      = useState('')
  const [city,      setCity]      = useState('')
  const [stateCode, setStateCode] = useState('')
  const [eventType, setEventType] = useState('Road Race')
  const [priority,  setPriority]  = useState('B Race')
  const [brSearch,  setBrSearch]  = useState('')
  const [brRegion,  setBrRegion]  = useState('All')
  const [brEvents,  setBrEvents]  = useState([])
  const [brLoading, setBrLoading] = useState(false)
  const [brError,   setBrError]   = useState(null)
  const [brUrl,     setBrUrl]     = useState(null)
  const EVENT_TYPES = ['Crit', 'Road Race', 'Time Trial', 'Gran Fondo', 'Other']
  const PRIORITIES  = ['A Race', 'B Race', 'C Race']
  const canSubmit = name.trim().length > 0
  const location  = [city.trim(), stateCode].filter(Boolean).join(', ')

  useEffect(() => {
    if (tab !== 'bikereg') return
    let cancelled = false
    setBrLoading(true)
    setBrError(null)
    const regions = brRegion === 'All' ? BR_REGIONS_CAL : [brRegion]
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
  }, [tab, brRegion])

  const addedNames = new Set(seasonRaces.map(r => r.name.toLowerCase()))
  const ROAD_TYPES = new Set(['Criterium', 'Road Race'])
  const brRawTypes = Array.from(new Set(brEvents.map(e => e.eventType)))
  const brTypeOptions = ['All', ...Array.from(new Set(brRawTypes.map(t => ROAD_TYPES.has(t) ? 'Road' : t))).sort()]
  const [brType, setBrType] = useState('All')
  const q = brSearch.trim().toLowerCase()
  const brResults = brEvents
    .filter(e => {
      const matchType = brType === 'All' || (brType === 'Road' ? ROAD_TYPES.has(e.eventType) : e.eventType === brType)
      const matchQ = !q || e.name.toLowerCase().includes(q) || e.location.toLowerCase().includes(q)
      return matchType && matchQ
    })
    .sort((a, b) => a.date.localeCompare(b.date))

  // Map BikeReg type names to the app's EventForm type options
  const BR_TO_APP_TYPE = {
    Criterium: 'Crit', 'Mountain Bike': 'Other', Cyclocross: 'Other', Track: 'Other', Gravel: 'Other',
  }

  function fillFromBikeReg(e) {
    const [loc, st] = e.location.split(', ')
    setName(e.name)
    setCity(loc ?? '')
    setStateCode(st ?? '')
    setEventType(BR_TO_APP_TYPE[e.eventType] ?? e.eventType)
    setBrUrl(e.url ?? null)
    setTab('manual')
  }

  return (
    <div className="space-y-3">
      {/* Tabs */}
      <div className="flex gap-0 -mx-1" style={{ borderBottom: 'var(--border)' }}>
        {[
          { key: 'manual', label: 'Manual' },
          { key: 'bikereg', label: 'Find on BikeReg', badge: 'BR' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium relative"
            style={{
              color: tab === t.key ? 'var(--color-text)' : 'var(--color-text-muted)',
              borderBottom: tab === t.key ? '2px solid #0A1628' : '2px solid transparent',
              marginBottom: '-1px',
            }}>
            {t.label}
            {t.badge && (
              <span className="text-[8px] font-bold px-1 py-px rounded"
                style={{ backgroundColor: '#FF6B00', color: '#fff' }}>{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* BikeReg search panel */}
      {tab === 'bikereg' && (
        <div className="space-y-2">
          {/* Region pills */}
          <div className="flex gap-1 flex-wrap">
            {['All','Northeast','New England','Mid Atlantic','Southeast','South Central','Midwest','Rocky Mountain','Northwest','Southwest'].map(r => (
              <button key={r} onClick={() => setBrRegion(r)}
                className="px-2 py-0.5 rounded-full text-[9px] font-medium transition-all"
                style={{ backgroundColor: brRegion === r ? '#0A1628' : 'rgba(15,31,28,0.06)', color: brRegion === r ? '#fff' : 'var(--color-text-muted)' }}>
                {r}
              </button>
            ))}
          </div>
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
            placeholder="Search events or locations…"
            value={brSearch} onChange={e => setBrSearch(e.target.value)}
            autoFocus
          />
          {/* Type filter pills — derived from loaded events */}
          {brTypeOptions.length > 1 && (
            <div className="flex gap-1 flex-wrap">
              {brTypeOptions.map(t => (
                <button key={t} onClick={() => setBrType(t)}
                  className="px-2 py-0.5 rounded-full text-[9px] font-medium transition-all"
                  style={{ backgroundColor: brType === t ? '#0A1628' : 'rgba(15,31,28,0.06)', color: brType === t ? '#fff' : 'var(--color-text-muted)' }}>
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
            {brLoading && (
              <div className="flex items-center justify-center gap-2 py-6">
                <div className="w-4 h-4 rounded-full border-2 animate-spin"
                  style={{ borderColor: 'rgba(15,31,28,0.1)', borderTopColor: '#0A1628' }} />
                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Loading…</span>
              </div>
            )}
            {!brLoading && brError && (
              <p className="text-xs text-center py-4" style={{ color: '#E85555' }}>Could not load events. Is the API server running?</p>
            )}
            {!brLoading && !brError && brResults.length === 0 && (
              <p className="text-xs text-center py-4" style={{ color: 'var(--color-text-muted)' }}>No events found.</p>
            )}
            {!brLoading && !brError && brResults.map(e => {
              const isAdded = addedNames.has(e.name.toLowerCase())
              const d = new Date(e.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              return (
                <div key={e.id}
                  className="rounded-xl px-3 py-2.5 flex items-start justify-between gap-2"
                  style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-xs leading-tight truncate">{e.name}</p>
                    <p className="text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
                      {d} · {e.eventType}
                    </p>
                    <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>📍 {e.location}</p>
                  </div>
                  {isAdded ? (
                    <span className="shrink-0 text-[10px] font-semibold px-2 py-1 rounded-full"
                      style={{ backgroundColor: 'rgba(0,200,150,0.1)', color: '#00C896' }}>✓ In season</span>
                  ) : (
                    <button onClick={ev => { ev.stopPropagation(); fillFromBikeReg(e) }}
                      className="shrink-0 text-[10px] font-semibold px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: '#0A1628', color: '#fff' }}>Select</button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onCancel}
              className="flex-1 py-2.5 rounded-full text-sm font-medium"
              style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
          </div>
        </div>
      )}

      {/* Manual entry form */}
      {tab === 'manual' && (
        <div className="space-y-3">
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
            placeholder="Event name (e.g. Tour of Somerville)"
            value={name} onChange={e => setName(e.target.value)}
          />
          <div className="flex gap-2">
            <input
              className="flex-1 rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
              placeholder="City"
              value={city} onChange={e => setCity(e.target.value)}
            />
            <select
              value={stateCode} onChange={e => setStateCode(e.target.value)}
              className="rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)', color: stateCode ? '#1A2421' : '#637068', width: 80 }}>
              <option value="">State</option>
              {US_STATES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Event Type</p>
            <div className="flex gap-2 flex-wrap">
              {EVENT_TYPES.map(t => (
                <button key={t} onClick={() => setEventType(t)}
                  className="px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                  style={{
                    backgroundColor: eventType === t ? '#0A1628' : 'rgba(15,31,28,0.05)',
                    color: eventType === t ? '#fff' : 'var(--color-text)',
                  }}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-text-muted)' }}>Race Priority</p>
            <div className="flex gap-2">
              {PRIORITIES.map(p => (
                <button key={p} onClick={() => setPriority(p)}
                  className="flex-1 py-2 rounded-full text-xs font-semibold transition-all"
                  style={{
                    backgroundColor: priority === p ? '#FF2D78' : 'rgba(15,31,28,0.05)',
                    color: priority === p ? '#fff' : 'var(--color-text)',
                  }}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onCancel}
              className="flex-1 py-2.5 rounded-full text-sm font-medium"
              style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>Cancel</button>
            <button
              onClick={() => { if (canSubmit) onSave({ type: 'event', name: name.trim(), location, eventType, priority, url: brUrl }) }}
              className="flex-1 py-2.5 rounded-full text-sm font-semibold"
              style={{ backgroundColor: '#FF2D78', color: '#fff', opacity: canSubmit ? 1 : 0.45 }}>
              Add event
            </button>
          </div>
        </div>
      )}
    </div>
  )
}


// ─── Helpers for plan/actual comparison ──────────────────────────────────────

function parsePlanSecs(str) {
  if (!str) return 0
  let s = 0
  const h = str.match(/(\d+)h/)
  const m = str.match(/(\d+)m/)
  if (h) s += parseInt(h[1]) * 3600
  if (m) s += parseInt(m[1]) * 60
  return s
}

// ─── Workout Builder ──────────────────────────────────────────────────────────

const INTERVAL_TYPES = [
  { id: 'warmup',           label: 'Warmup',           desc: 'Gradual ramp from easy to target intensity' },
  { id: 'cooldown',         label: 'Cooldown',         desc: 'Progressive ease-down from working pace' },
  { id: 'recovery',         label: 'Recovery',         desc: 'Sustained easy effort — HR low throughout' },
  { id: 'hard',             label: 'Hard',             desc: 'Single sustained hard effort block' },
  { id: 'hard_easy',        label: 'Hard-Easy',        desc: 'Alternating work and rest intervals' },
  { id: 'hard_harder_easy', label: 'Hard-Harder-Easy', desc: 'Escalating blocks — hard, harder, recovery' },
  { id: 'ramp_up',          label: 'Ramp Up',          desc: 'Step-wise intensity increases' },
  { id: 'ramp_down',        label: 'Ramp Down',        desc: 'Step-wise intensity decreases' },
]

const ATHLETE_FTP    = 360
// zoneColor, recWorkoutSegs, recWorkoutBlocks, calcBlockDurationStandalone imported from trainingRec.js

function fmtDurShort(min) {
  const totalSec = Math.round(min * 60)
  const m = Math.floor(totalSec / 60), s = totalSec % 60
  return s > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${m}m`
}

function stepDur(val, dir, minVal = 0.25, maxVal = 30) {
  const step = val < 2 ? 0.25 : val < 5 ? 0.5 : 1
  return dir > 0 ? Math.min(maxVal, val + step) : Math.max(minVal, val - step)
}

function fmtDurHMS(min) {
  const totalSec = Math.round((min ?? 0) * 60)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function parseDurInput(str, minVal, maxVal) {
  const t = str.trim()
  // H:MM:SS
  const hmsMatch = t.match(/^(\d+):(\d{1,2}):(\d{1,2})$/)
  if (hmsMatch) {
    const h = parseInt(hmsMatch[1]), m = parseInt(hmsMatch[2]), s = parseInt(hmsMatch[3])
    if (m >= 60 || s >= 60) return null
    const res = h * 60 + m + s / 60
    return Math.max(minVal, Math.min(maxVal, res))
  }
  // M:SS
  const msMatch = t.match(/^(\d+):(\d{1,2})$/)
  if (msMatch) {
    const m = parseInt(msMatch[1]), s = parseInt(msMatch[2])
    if (s >= 60) return null
    const res = m + s / 60
    return Math.max(minVal, Math.min(maxVal, res))
  }
  const num = parseFloat(t)
  if (!isNaN(num) && num > 0) return Math.max(minVal, Math.min(maxVal, num))
  return null
}

function DurInput({ val, onChange, minVal = 0.25, maxVal = 30 }) {
  const displayKey = fmtDurShort(val ?? minVal)
  const editDefault = fmtDurHMS(val ?? minVal)
  return (
    <div className="flex items-center gap-0.5">
      <button onClick={() => onChange(stepDur(val ?? minVal, -1, minVal, maxVal))}
        className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)', fontSize: 12 }}>−</button>
      <input
        key={displayKey}
        type="text"
        defaultValue={editDefault}
        className="data-value text-xs font-semibold text-center"
        style={{ width: '4.5rem', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(15,31,28,0.15)', outline: 'none', color: 'var(--color-text)', padding: '0 2px' }}
        onFocus={e => e.target.select()}
        onBlur={e => {
          const parsed = parseDurInput(e.target.value, minVal, maxVal)
          if (parsed !== null) onChange(parsed)
          else e.target.value = editDefault
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
          if (e.key === 'Escape') { e.target.value = editDefault; e.target.blur() }
        }}
      />
      <button onClick={() => onChange(stepDur(val ?? minVal, 1, minVal, maxVal))}
        className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text)', fontSize: 12 }}>+</button>
    </div>
  )
}

function WorkoutBuilder({ dateStr, existing, onClose, onSave, ftp = ATHLETE_FTP }) {
  const d = new Date(dateStr + 'T00:00:00')
  const dayLabel = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

  function fmtMin(min) {
    if (!min) return '0m'
    if (min < 1) return `${Math.round(min * 60)}s`
    const h = Math.floor(min / 60), m = Math.floor(min % 60), s = Math.round((min % 1) * 60)
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
    return s > 0 ? `${m}m ${s}s` : `${m}m`
  }

  // Returns shape segments for a block, using its live interval config
  function getBlockShape(b) {
    const s = b.sets ?? 4, st = b.steps ?? 4
    switch (b.type) {
      case 'hard_easy':
        return Array.from({ length: s }, () => [
          { dur: b.workMin ?? 4, v: (b.workFtpPct ?? 95) / 100 },
          { dur: b.restMin ?? 2, v: (b.restFtpPct ?? 55) / 100 },
        ]).flat()
      case 'hard_harder_easy':
        return Array.from({ length: s }, () => [
          { dur: b.hardMin ?? 3,   v: (b.hardFtpPct ?? 85) / 100 },
          { dur: b.harderMin ?? 2, v: (b.harderFtpPct ?? 100) / 100 },
          { dur: b.easyMin ?? 2,   v: (b.easyFtpPct ?? 50) / 100 },
        ]).flat()
      case 'ramp_up': {
        const lo = (b.ftpLow ?? 35) / 100, hi = (b.ftpHigh ?? 88) / 100
        return Array.from({ length: st }, (_, i) => ({
          dur: b.stepMin ?? 5, v: lo + (i / Math.max(st - 1, 1)) * (hi - lo),
        }))
      }
      case 'ramp_down': {
        const hi = (b.ftpHigh ?? 88) / 100, lo = (b.ftpLow ?? 35) / 100
        return Array.from({ length: st }, (_, i) => ({
          dur: b.stepMin ?? 5, v: hi - (i / Math.max(st - 1, 1)) * (hi - lo),
        }))
      }
      default:
        return [{ dur: b.durationMin ?? 15, v: (b.ftpPct ?? 60) / 100 }]
    }
  }

  // Calculated total minutes for a block
  function calcBlockDuration(b) {
    switch (b.type) {
      case 'hard_easy':        return (b.sets ?? 4) * ((b.workMin ?? 4) + (b.restMin ?? 2))
      case 'hard_harder_easy': return (b.sets ?? 3) * ((b.hardMin ?? 3) + (b.harderMin ?? 2) + (b.easyMin ?? 2))
      case 'ramp_up':
      case 'ramp_down':        return (b.steps ?? 4) * (b.stepMin ?? 5)
      default:                 return b.durationMin ?? 15
    }
  }

  const [name,          setName]          = useState(existing?.name ?? existing?.type ?? '')
  const [blocks,        setBlocks]        = useState(existing?.blocks ?? [])
  // Workout-level intensity
  const [intensityMode]  = useState(existing?.intensityMode ?? 'ftp_pct')
  const [ftpPct]                = useState(existing?.ftpPct ?? 80)
  const [powerLow]            = useState(existing?.powerLow ?? 200)
  const [powerHigh]          = useState(existing?.powerHigh ?? 250)
  const [hrPct]                  = useState(existing?.hrPct ?? 75)
  const [hrLow]                  = useState(existing?.hrLow ?? 140)
  const [hrHigh]                = useState(existing?.hrHigh ?? 160)

  const totalMin = blocks.reduce((s, b) => s + calcBlockDuration(b), 0)

  function addBlock(typeId) {
    const defaults = {
      warmup:           { durationMin: 15, ftpPct: 60 },
      cooldown:         { durationMin: 10, ftpPct: 50 },
      recovery:         { durationMin: 20, ftpPct: 40 },
      hard:             { durationMin: 10, ftpPct: 105 },
      hard_easy:        { sets: 4, workMin: 4, restMin: 2, workFtpPct: 95, restFtpPct: 55 },
      hard_harder_easy: { sets: 3, hardMin: 3, harderMin: 2, easyMin: 2, hardFtpPct: 85, harderFtpPct: 100, easyFtpPct: 50 },
      ramp_up:          { steps: 4, stepMin: 5, ftpLow: 35, ftpHigh: 88 },
      ramp_down:        { steps: 4, stepMin: 5, ftpHigh: 88, ftpLow: 35 },
    }
    setBlocks(prev => [...prev, { id: Date.now() + Math.random(), type: typeId, ...defaults[typeId] }])
  }

  function updateBlock(id, patch) {
    setBlocks(prev => prev.map(b => b.id === id ? { ...b, ...patch } : b))
  }

  function removeBlock(id) {
    setBlocks(prev => prev.filter(b => b.id !== id))
  }

  // Preview: flatten all blocks into proportional segments
  const allPreviewSegs = blocks.flatMap(b => getBlockShape(b))
  const previewTotal   = allPreviewSegs.reduce((s, x) => s + x.dur, 0)
  const autoTSS = estTSSFromSegs(allPreviewSegs)
  const PH = 52

  return (
    <div className="rounded-2xl p-5" style={{ border: 'var(--border)', boxShadow: '0 4px 20px rgba(15,31,28,0.10)', backgroundColor: '#FFFFFF' }}>

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="font-semibold text-base">{existing ? 'Edit workout' : 'Plan workout'}</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{dayLabel}</p>
        </div>
        <button onClick={onClose}
          className="w-7 h-7 rounded-full flex items-center justify-center text-sm"
          style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
      </div>

      {/* Prior load note */}
      <div className="rounded-xl px-3 py-2.5 mb-5 flex items-start gap-2"
        style={{ backgroundColor: 'rgba(245,166,35,0.06)', border: '0.5px solid rgba(245,166,35,0.2)' }}>
        <span className="text-xs mt-0.5">⚡</span>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
          <span className="font-medium" style={{ color: '#B87000' }}>Prior day load moderate.</span>
          {' '}Yesterday&apos;s 10.5h of commitments may reduce adaptability — consider keeping intensity at the lower end of the target range.
        </p>
      </div>

      <div className="space-y-5">

        {/* Workout name */}
        <div>
          <p className="section-title mb-2">Workout name</p>
          <input
            className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
            placeholder="e.g. Tuesday intervals, Pre-race activation"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </div>


        {/* Interval palette — click to add */}
        <div>
          <p className="section-title mb-2">Add interval blocks</p>
          <div className="flex flex-wrap gap-1.5">
            {INTERVAL_TYPES.map((it, idx) => (
              <button key={it.id}
                onClick={() => addBlock(it.id)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all"
                style={{
                  backgroundColor: 'rgba(15,31,28,0.05)',
                  border: 'var(--border)',
                  color: 'var(--color-text)',
                  cursor: 'pointer',
                }}
                title={it.desc}>
                <span style={{ color: 'var(--color-accent)', fontSize: 9, fontWeight: 700 }}>{idx + 1}</span>
                {it.label}
              </button>
            ))}
          </div>
        </div>

        {/* Timeline */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="section-title">Workout timeline</p>
            {blocks.length > 0 && (
              <span className="data-value text-xs font-bold" style={{ color: 'var(--color-accent)' }}>
                {fmtMin(totalMin)} total
              </span>
            )}
          </div>

          {blocks.length === 0 ? (
            <div className="rounded-xl flex flex-col items-center justify-center gap-1.5 py-8"
              style={{ border: '1.5px dashed rgba(15,31,28,0.15)', backgroundColor: 'rgba(15,31,28,0.02)' }}>
              <p className="text-sm font-medium" style={{ color: 'var(--color-text-muted)' }}>No blocks yet</p>
              <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Click an interval block above to add it</p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {blocks.map((block) => {
                const it    = INTERVAL_TYPES.find(t => t.id === block.type)
                const shape = getBlockShape(block)
                const tot   = shape.reduce((s, x) => s + x.dur, 0)
                const dur   = calcBlockDuration(block)
                const MH    = 24
                const isStructured = ['hard_easy','hard_harder_easy','ramp_up','ramp_down'].includes(block.type)

                function Stepper({ val, onDec, onInc, suffix = 'm', minW = 'w-8', isDur = false }) {
                  return (
                    <div className="flex items-center gap-0.5">
                      <button onClick={onDec} className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)', fontSize: 12 }}>−</button>
                      <span className={`data-value text-xs font-semibold ${minW} text-center`}>{isDur ? fmtDurShort(val) : `${val}${suffix}`}</span>
                      <button onClick={onInc} className="w-5 h-5 rounded-full flex items-center justify-center"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text)', fontSize: 12 }}>+</button>
                    </div>
                  )
                }

                return (
                  <div key={block.id} className="rounded-xl overflow-hidden"
                    style={{ border: 'var(--border)', backgroundColor: '#FFFFFF' }}>

                    {/* Header row */}
                    <div className="flex items-center gap-2.5 px-3 py-2" style={{ borderBottom: isStructured ? '0.5px solid rgba(15,31,28,0.06)' : 'none', backgroundColor: isStructured ? 'rgba(15,31,28,0.02)' : 'transparent' }}>
                      <div style={{ display: 'flex', height: MH + 'px', gap: '1.5px', alignItems: 'flex-end', flexShrink: 0 }}>
                        {shape.map((s, si) => (
                          <div key={si} style={{
                            width: Math.max((s.dur / tot) * 36, 2) + 'px',
                            height: Math.max(s.v * MH, 2) + 'px',
                            backgroundColor: zoneColor(s.v),
                            borderRadius: '1px 1px 0 0',
                          }} />
                        ))}
                      </div>
                      <p className="text-xs font-semibold flex-1">{it?.label}</p>
                      <span className="data-value text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: 'rgba(0,200,150,0.08)', color: '#00A87E' }}>
                        {fmtMin(dur)}
                      </span>
                      <button onClick={() => removeBlock(block.id)}
                        className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] ml-0.5 flex-shrink-0"
                        style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>
                    </div>

                    {/* Config row — duration + intensity for simple types, interval config for structured */}
                    <div className="px-3 py-2 space-y-2">
                      {!isStructured && (
                        <>
                          <div className="flex items-center gap-4 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Duration</p>
                              <DurInput
                                val={block.durationMin}
                                onChange={v => updateBlock(block.id, { durationMin: v })}
                                minVal={0.25}
                                maxVal={180}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>% FTP</p>
                              <Stepper
                                val={block.ftpPct ?? 60}
                                suffix="%"
                                onDec={() => updateBlock(block.id, { ftpPct: Math.max(10, (block.ftpPct ?? 60) - 5) })}
                                onInc={() => updateBlock(block.id, { ftpPct: Math.min(120, (block.ftpPct ?? 60) + 5) })}
                                minW="w-10"
                              />
                              {ftp > 0 && (
                                <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                  {Math.round((block.ftpPct ?? 60) / 100 * ftp)}w
                                </span>
                              )}
                            </div>
                          </div>
                        </>
                      )}

                      {block.type === 'hard_easy' && (
                        <>
                          <div className="flex items-center gap-3 flex-wrap">
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Sets</p>
                              <Stepper val={block.sets ?? 4} suffix=""
                                onDec={() => updateBlock(block.id, { sets: Math.max(1, (block.sets ?? 4) - 1) })}
                                onInc={() => updateBlock(block.id, { sets: Math.min(20, (block.sets ?? 4) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Work</p>
                              <DurInput val={block.workMin ?? 4}
                                onChange={v => updateBlock(block.id, { workMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Rest</p>
                              <DurInput val={block.restMin ?? 2}
                                onChange={v => updateBlock(block.id, { restMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Work % FTP</p>
                              <Stepper val={block.workFtpPct ?? 95} suffix="%"
                                onDec={() => updateBlock(block.id, { workFtpPct: Math.max(50, (block.workFtpPct ?? 95) - 5) })}
                                onInc={() => updateBlock(block.id, { workFtpPct: Math.min(150, (block.workFtpPct ?? 95) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.workFtpPct ?? 95) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Rest % FTP</p>
                              <Stepper val={block.restFtpPct ?? 55} suffix="%"
                                onDec={() => updateBlock(block.id, { restFtpPct: Math.max(10, (block.restFtpPct ?? 55) - 5) })}
                                onInc={() => updateBlock(block.id, { restFtpPct: Math.min(100, (block.restFtpPct ?? 55) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.restFtpPct ?? 55) / 100 * ftp)}w</span>}
                            </div>
                          </div>
                        </>
                      )}

                      {block.type === 'hard_harder_easy' && (
                        <>
                          <div className="flex items-center gap-3 flex-wrap">
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Sets</p>
                              <Stepper val={block.sets ?? 3} suffix=""
                                onDec={() => updateBlock(block.id, { sets: Math.max(1, (block.sets ?? 3) - 1) })}
                                onInc={() => updateBlock(block.id, { sets: Math.min(10, (block.sets ?? 3) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Hard</p>
                              <DurInput val={block.hardMin ?? 3}
                                onChange={v => updateBlock(block.id, { hardMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Harder</p>
                              <DurInput val={block.harderMin ?? 2}
                                onChange={v => updateBlock(block.id, { harderMin: v })} />
                            </div>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Easy</p>
                              <DurInput val={block.easyMin ?? 2}
                                onChange={v => updateBlock(block.id, { easyMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Hard % FTP</p>
                              <Stepper val={block.hardFtpPct ?? 85} suffix="%"
                                onDec={() => updateBlock(block.id, { hardFtpPct: Math.max(50, (block.hardFtpPct ?? 85) - 5) })}
                                onInc={() => updateBlock(block.id, { hardFtpPct: Math.min(150, (block.hardFtpPct ?? 85) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.hardFtpPct ?? 85) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Harder % FTP</p>
                              <Stepper val={block.harderFtpPct ?? 100} suffix="%"
                                onDec={() => updateBlock(block.id, { harderFtpPct: Math.max(50, (block.harderFtpPct ?? 100) - 5) })}
                                onInc={() => updateBlock(block.id, { harderFtpPct: Math.min(150, (block.harderFtpPct ?? 100) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.harderFtpPct ?? 100) / 100 * ftp)}w</span>}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Easy % FTP</p>
                              <Stepper val={block.easyFtpPct ?? 50} suffix="%"
                                onDec={() => updateBlock(block.id, { easyFtpPct: Math.max(10, (block.easyFtpPct ?? 50) - 5) })}
                                onInc={() => updateBlock(block.id, { easyFtpPct: Math.min(100, (block.easyFtpPct ?? 50) + 5) })}
                                minW="w-10" />
                              {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round((block.easyFtpPct ?? 50) / 100 * ftp)}w</span>}
                            </div>
                          </div>
                        </>
                      )}

                      {(block.type === 'ramp_up' || block.type === 'ramp_down') && (
                        <>
                          <div className="flex items-center gap-3 flex-wrap">
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Steps</p>
                              <Stepper val={block.steps ?? 4} suffix=""
                                onDec={() => updateBlock(block.id, { steps: Math.max(2, (block.steps ?? 4) - 1) })}
                                onInc={() => updateBlock(block.id, { steps: Math.min(12, (block.steps ?? 4) + 1) })} />
                            </div>
                            <span className="text-xs mt-4" style={{ color: 'var(--color-text-muted)' }}>×</span>
                            <div>
                              <p className="text-[10px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Per step</p>
                              <DurInput val={block.stepMin ?? 5}
                                onChange={v => updateBlock(block.id, { stepMin: v })} />
                            </div>
                            <p className="text-[10px] mt-4 data-value" style={{ color: 'var(--color-text-muted)' }}>
                              = {fmtMin(dur)} total
                            </p>
                          </div>
                          <div className="flex items-center gap-4 flex-wrap pt-1" style={{ borderTop: '0.5px solid rgba(15,31,28,0.06)' }}>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{block.type === 'ramp_up' ? 'Start' : 'Start'} % FTP</p>
                              <Stepper
                                val={block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)}
                                suffix="%"
                                onDec={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })
                                  : updateBlock(block.id, { ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })}
                                onInc={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })
                                  : updateBlock(block.id, { ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })}
                                minW="w-10"
                              />
                              {ftp > 0 && (
                                <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                  {Math.round((block.type === 'ramp_up' ? (block.ftpLow ?? 35) : (block.ftpHigh ?? 88)) / 100 * ftp)}w
                                </span>
                              )}
                            </div>
                            <span className="text-xs mt-0" style={{ color: 'var(--color-text-muted)' }}>→</span>
                            <div className="flex items-center gap-1.5">
                              <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>End % FTP</p>
                              <Stepper
                                val={block.type === 'ramp_up' ? (block.ftpHigh ?? 88) : (block.ftpLow ?? 35)}
                                suffix="%"
                                onDec={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpHigh: Math.max(40, (block.ftpHigh ?? 88) - 5) })
                                  : updateBlock(block.id, { ftpLow: Math.max(10, (block.ftpLow ?? 35) - 5) })}
                                onInc={() => block.type === 'ramp_up'
                                  ? updateBlock(block.id, { ftpHigh: Math.min(150, (block.ftpHigh ?? 88) + 5) })
                                  : updateBlock(block.id, { ftpLow: Math.min(80, (block.ftpLow ?? 35) + 5) })}
                                minW="w-10"
                              />
                              {ftp > 0 && (
                                <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>
                                  {Math.round((block.type === 'ramp_up' ? (block.ftpHigh ?? 88) : (block.ftpLow ?? 35)) / 100 * ftp)}w
                                </span>
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Workout shape preview */}
        {blocks.length > 0 && (
          <div className="rounded-xl overflow-hidden" style={{ backgroundColor: 'rgba(15,31,28,0.03)', border: 'var(--border)', padding: '10px 12px 8px' }}>
            <div className="flex items-center justify-between mb-2">
              <p className="section-title">Workout shape</p>
              {autoTSS > 0 && (
                <span className="data-value text-[11px] font-semibold px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E' }}>
                  ~{autoTSS} TSS
                </span>
              )}
            </div>
            <div style={{ display: 'flex', height: PH + 'px', gap: '2px', alignItems: 'flex-end' }}>
              {allPreviewSegs.map((s, i) => (
                <div key={i} style={{
                  flex: s.dur / previewTotal,
                  height: Math.max(s.v * PH, 3) + 'px',
                  backgroundColor: zoneColor(s.v),
                  borderRadius: '2px 2px 0 0',
                  minWidth: '3px',
                }} />
              ))}
            </div>
            <div style={{ height: '1px', backgroundColor: 'rgba(15,31,28,0.10)', margin: '0 0 4px' }} />
            <div className="flex items-center justify-between">
              <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Start</span>
              <div className="flex items-center gap-2.5">
                {[['#9CA8A4','Z1'],['#4A9EE8','Z2'],['#22C55E','Z3'],['#F5A623','Z4'],['#E85555','Z5+']].map(([c,l]) => (
                  <span key={l} className="flex items-center gap-1 text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: c, display: 'inline-block' }} />{l}
                  </span>
                ))}
              </div>
              <span className="data-value text-[9px]" style={{ color: 'var(--color-text-muted)' }}>Finish</span>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-2 pt-1">
          <button onClick={onClose}
            className="flex-1 py-2 rounded-full text-sm font-medium"
            style={{ backgroundColor: 'rgba(15,31,28,0.05)', color: 'var(--color-text-muted)' }}>
            Cancel
          </button>
          <button
            className="px-4 py-2 rounded-full text-sm font-medium flex items-center gap-2"
            style={{ backgroundColor: '#FC6719', color: '#fff' }}
            title="Download as .zwo — drag into ~/Documents/Zwift/Workouts to load in Zwift"
            onClick={() => {
              const segs = allPreviewSegs
              if (!segs.length) return
              const items = segs.map(s =>
                `    <SteadyState Duration="${Math.round(s.dur * 60)}" Power="${s.v.toFixed(3)}"/>`
              ).join('\n')
              const xml = `<?xml version="1.0" encoding="utf-8"?>\n<workout_file>\n  <author>CadenceIQ</author>\n  <name>${(name || 'CadenceIQ Workout').replace(/[<>&"]/g, '')}</name>\n  <description></description>\n  <sportType>bike</sportType>\n  <tags/>\n  <workout>\n${items}\n  </workout>\n</workout_file>`
              const a = document.createElement('a')
              a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }))
              a.download = `${(name || 'cadenceiq-workout').replace(/\s+/g, '-').toLowerCase()}.zwo`
              a.click()
              URL.revokeObjectURL(a.href)
            }}>
            <span className="text-base">⚡</span> Export .zwo
          </button>
          <button
            onClick={() => { if (onSave) onSave({ name, blocks, intensityMode, ftpPct, powerLow, powerHigh, hrPct, hrLow, hrHigh, totalMin, tss: autoTSS }); else onClose() }}
            className="flex-1 py-2 rounded-full text-sm font-semibold"
            style={{ backgroundColor: 'var(--color-header)', color: '#ffffff' }}>
            Save workout
          </button>
        </div>

      </div>
    </div>
  )
}

// ─── Life event modal ─────────────────────────────────────────────────────────

function LifeEventModal({ onClose, onConfirm }) {
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({ type: '', name: '', day: '2026-06-02', sleep: 'None', alcohol: 'None', stress: 3, canTrain: 'Yes fully' })
  const score    = lifeLoadScore(form)
  const severity = severityLabel(score)
  const impacts  = trainingImpacts(form, score)

  function chip(label, field, val) {
    const active = form[field] === val
    return (
      <button key={val} onClick={() => setForm(f => ({ ...f, [field]: val }))}
        className="px-3 py-1.5 rounded-full text-xs font-medium transition-all"
        style={{
          backgroundColor: active ? '#0A1628' : 'rgba(15,31,28,0.05)',
          color:            active ? '#ffffff'  : 'var(--color-text)',
          border:           active ? 'none'     : 'var(--border)',
          fontWeight:       active ? 600        : 400,
        }}>
        {label}
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(10,22,40,0.5)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 relative"
        style={{ backgroundColor: '#FFFFFF', boxShadow: '0 4px 20px rgba(15,31,28,0.10)' }}>
        <div className="flex items-center gap-2 mb-5">
          {[1,2,3].map(s => (
            <div key={s} className="h-1 flex-1 rounded-full transition-all"
              style={{ backgroundColor: s <= step ? 'var(--color-header)' : 'rgba(15,31,28,0.10)' }} />
          ))}
        </div>
        <button onClick={onClose} className="absolute top-5 right-5 w-7 h-7 rounded-full flex items-center justify-center text-sm"
          style={{ backgroundColor: 'rgba(15,31,28,0.06)', color: 'var(--color-text-muted)' }}>✕</button>

        {step === 1 && <>
          <p className="font-semibold text-base mb-1">Log a life event</p>
          <p className="text-xs mb-4" style={{ color: 'var(--color-text-muted)' }}>Step 1 of 3 — What happened?</p>
          <p className="section-title mb-2">Event type</p>
          <div className="flex flex-wrap gap-2 mb-4">{EVENT_TYPES.map(et => chip(et.label, 'type', et.id))}</div>
          <p className="section-title mb-2">Name</p>
          <input className="w-full rounded-xl px-3 py-2.5 text-sm mb-4 outline-none"
            style={{ border: 'var(--border)', backgroundColor: 'rgba(15,31,28,0.03)' }}
            placeholder="e.g. Wedding weekend, Business trip" value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <button className="btn-primary w-full justify-center" disabled={!form.type}
            style={{ opacity: form.type ? 1 : 0.4 }} onClick={() => setStep(2)}>Continue</button>
        </>}

        {step === 2 && <>
          <p className="font-semibold text-base mb-1">Training impact</p>
          <p className="text-xs mb-4" style={{ color: 'var(--color-text-muted)' }}>Step 2 of 3 — Help us adjust your plan</p>
          <p className="section-title mb-2">Sleep impact</p>
          <div className="flex gap-2 flex-wrap mb-4">{SLEEP_OPTS.map(o => chip(o, 'sleep', o))}</div>
          <p className="section-title mb-2">Alcohol / nutrition</p>
          <div className="flex gap-2 flex-wrap mb-4">{ALCOHOL_OPTS.map(o => chip(o, 'alcohol', o))}</div>
          <p className="section-title mb-2">Mental stress <span className="ml-2 data-value font-semibold normal-case tracking-normal" style={{ color: 'var(--color-text)' }}>{form.stress}/10</span></p>
          <input type="range" min="1" max="10" step="1" value={form.stress}
            onChange={e => setForm(f => ({ ...f, stress: Number(e.target.value) }))}
            className="w-full mb-4" style={{ accentColor: 'var(--color-header)' }} />
          <p className="section-title mb-2">Can you train?</p>
          <div className="flex gap-2 flex-wrap mb-6">{TRAIN_OPTS.map(o => chip(o, 'canTrain', o))}</div>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1 justify-center" style={{ border: 'var(--border)' }} onClick={() => setStep(1)}>Back</button>
            <button className="btn-primary flex-1 justify-center" onClick={() => setStep(3)}>Calculate impact</button>
          </div>
        </>}

        {step === 3 && <>
          <p className="font-semibold text-base mb-1">Life Load Score</p>
          <p className="text-xs mb-4" style={{ color: 'var(--color-text-muted)' }}>Step 3 of 3 — Review training adjustments</p>
          <div className="flex items-center gap-4 mb-2">
            <span className="data-value text-4xl font-semibold">{score}</span>
            <span className="text-xs px-3 py-1 rounded-full font-semibold" style={{ backgroundColor: severity.bg, color: severity.color }}>{severity.label}</span>
          </div>
          <div className="h-2 rounded-full mb-4" style={{ backgroundColor: 'rgba(15,31,28,0.08)' }}>
            <div className="h-2 rounded-full transition-all" style={{ width: `${score}%`, backgroundColor: severity.color }} />
          </div>
          <p className="section-title mb-2">Training adjustments</p>
          <ul className="space-y-1.5 mb-6">
            {impacts.map((imp, i) => (
              <li key={i} className="flex items-start gap-2 text-xs" style={{ color: 'var(--color-text-muted)' }}>
                <span className="mt-0.5 shrink-0" style={{ color: 'var(--color-accent)' }}>✓</span>{imp}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1 justify-center" style={{ border: 'var(--border)' }} onClick={() => setStep(2)}>Back</button>
            <button className="btn-primary flex-1 justify-center"
              onClick={() => onConfirm({ date: form.day, name: form.name || 'Life event', type: form.type, time: 'TBD' })}>
              Confirm & apply
            </button>
          </div>
        </>}
      </div>
    </div>
  )
}
