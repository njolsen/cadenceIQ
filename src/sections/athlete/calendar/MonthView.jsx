import { useState, useEffect } from 'react'
import { TODAY, TRAINING_PLAN, MONTHS_RANGE, ITEM_TYPE_COLOR, parsePlanSecs } from './calendarData'
import SportIcon from './SportIcon'
import { toIsoDate } from '../../../lib/dates'
import { formatTss } from '../../../lib/tss'
import { tint } from '../../../lib/colors'
import { PHASE_COLORS } from '../season/seasonPlan'
import SeasonWeekTag from './SeasonWeekTag'
import { garminLabel, fromGarmin } from '../../../lib/garmin'

// The day's ride recorded by a Garmin device, for Garmin's attribution (CIQ-114).
const garminAct = day => (day.all ?? [day.primary]).find(fromGarmin)

// MonthView renders only the scrollable grid content — nav/headers live in WeeklyCalendar
export default function MonthView({ dividerRefs, todayRowRef, onDaySelect, onDayAdd, onDaySelectItem, onRemoveItem, onCopyItem, onSkipSession, onPasteToDay, getDaySummary, userWorkouts, sessionOverrides, copiedItem, scheduleBlocks = [], booked = {}, seasonWeeks = [], onActivitySelect }) {
  const today = TODAY
  const seasonWeek = Object.fromEntries(seasonWeeks.map(w => [w.start, w])) // CIQ-36: by Monday
  const [contextMenu, setContextMenu] = useState(null)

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
            const wos = userWorkouts[toIsoDate(d)] ?? []
            return s + wos.filter(w => w.type === 'bike').reduce((t, w) => t + (w.totalMin ?? 0), 0)
          }, 0)
          const userWorkoutTSS = weekDays.reduce((s, d) => {
            const wos = userWorkouts[toIsoDate(d)] ?? []
            return s + wos.reduce((t, w) => t + (w.tss ?? 0), 0)
          }, 0)
          const planTSS  = weekDays.reduce((s, d) => { const ses = TRAINING_PLAN[toIsoDate(d)]; return s + (ses?.tss ?? 0) }, 0) + userWorkoutTSS
          const planSecs = userBikeMins > 0 ? userBikeMins * 60 : weekDays.reduce((s, d) => { const ses = TRAINING_PLAN[toIsoDate(d)]; return s + (ses ? parsePlanSecs(ses.duration) : 0) }, 0)
          const actTSS   = weekDays.reduce((s, d) => { const a = getDaySummary(toIsoDate(d)); return s + (a?.totalTSS ?? 0) }, 0)
          const stravaActSecs = weekDays.reduce((s, d) => { const a = getDaySummary(toIsoDate(d)); return s + (a ? parsePlanSecs(a.totalDuration) : 0) }, 0)
          const actSecs  = stravaActSecs  // recorded rides only: planned minutes are not "actual"
          const actMiles = weekDays.reduce((s, d) => { const a = getDaySummary(toIsoDate(d)); return s + parseFloat(a?.totalDist ?? 0) }, 0)

          const isThisWeek = weekDays.some(d => toIsoDate(d) === today)
          const season = seasonWeek[toIsoDate(weekDays[0])] ?? null
          // Primary month = month of Wednesday (middle of week)
          const primaryMonth = weekDays[2].getMonth()
          const primaryYear  = weekDays[2].getFullYear()

          return (
            <div key={wi}>
              {/* Zero-height month markers: WeeklyCalendar reads them to sync the ‹ Month Year › header and for ‹ › jumps */}
              {monthStarts.map(d => {
                const my = d.getFullYear(), mm = d.getMonth(), key = `${my}-${mm}`
                return <div key={key} ref={el => { dividerRefs.current[key] = el }} data-month-key={key} style={{ height: 0 }} />
              })}
              <div ref={isThisWeek ? todayRowRef : null} className="flex"
                style={{ borderBottom: '1px solid rgb(var(--rgb-ink) / 0.20)', borderTop: wi === 0 ? '1px solid rgb(var(--rgb-ink) / 0.20)' : 'none' }}>
                {/* The season plan's block, as a thin stripe (also on a phone, where Total is hidden) */}
                <div className="shrink-0" style={{ width: 3, backgroundColor: season ? PHASE_COLORS[season.phase] : 'transparent' }}
                  title={season ? `${season.label} ${season.blockWeek}${season.tss != null ? ` · ${season.tss} TSS target` : ''}` : undefined} />
                <div className="grid flex-1" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                {weekDays.map((date) => {
                  const dateStr = toIsoDate(date)
                  const session = TRAINING_PLAN[dateStr]
                  const actDay  = getDaySummary(dateStr)
                  const isToday = dateStr === today
                  const isSecondaryMonth = date.getMonth() !== primaryMonth || date.getFullYear() !== primaryYear
                  return (
                          <button
                            key={dateStr}
                            onClick={() => copiedItem ? onPasteToDay(dateStr) : onDaySelect(dateStr)}
                            className="relative flex flex-col text-left transition-colors group min-w-0 px-1 sm:px-2.5 pt-2.5 pb-6 min-h-[110px] sm:min-h-[140px]"
                            style={{
                              backgroundColor: copiedItem ? 'rgb(var(--rgb-blue) / 0.05)' : isToday ? 'rgb(var(--rgb-pink) / 0.04)' : isSecondaryMonth ? 'rgb(var(--rgb-ink) / 0.025)' : 'var(--color-white)',
                              borderRight: '1px solid rgb(var(--rgb-ink) / 0.20)',
                              cursor: copiedItem ? 'copy' : 'pointer',
                              overflow: 'hidden',
                            }}
                          >
                            {/* Date + tick */}
                            <div className="flex items-center justify-between w-full mb-1.5">
                              <span className={`data-value text-sm font-bold${isToday ? ' w-6 h-6 rounded-full flex items-center justify-center text-white text-xs' : ''}`}
                                style={{ backgroundColor: isToday ? 'var(--color-pink)' : 'transparent', color: isToday ? 'var(--color-white)' : 'var(--color-text-muted)' }}>
                                {date.getDate()}
                              </span>
                              <span className="flex items-center gap-1.5">
                                {booked[dateStr] > 0 && (
                                  <span className="data-value text-[10px]" title={`${booked[dateStr]} h booked on your schedule`} style={{ color: 'var(--color-text-muted)' }}>
                                    {booked[dateStr]}<span className="hidden sm:inline"> h booked</span><span className="sm:hidden">h</span>
                                  </span>
                                )}
                                {actDay && (
                                  <span className="text-[10px] font-bold" style={{ color: 'var(--color-good-text)' }}>✓</span>
                                )}
                              </span>
                            </div>


                            {/* Completed activity — mini-box */}
                            {actDay && (
                              <div
                                className="rounded-lg px-1 sm:px-2 py-1.5 flex-1 flex flex-col justify-between cursor-pointer min-w-0"
                                style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.07)', border: '0.5px solid rgb(var(--rgb-good) / 0.2)' }}
                                onClick={e => { e.stopPropagation(); onActivitySelect?.(actDay) }}
                              >
                                <p className="text-xs font-semibold leading-tight flex items-center gap-1 min-w-0" style={{ color: 'var(--color-text)' }}>
                                  <SportIcon sport={actDay.primary.sport} size={12} color="var(--color-text)" />
                                  <span className="hidden sm:inline truncate">{actDay.primary.sport}</span>
                                </p>
                                {garminAct(actDay) && (
                                  <p className="text-[9px] sm:text-[10px] leading-tight truncate mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{garminLabel(garminAct(actDay))}</p>
                                )}
                                {actDay.totalDuration && (
                                  <p className="data-value text-[11px] sm:text-sm font-bold leading-tight sm:leading-none mt-1" style={{ color: 'var(--color-text)' }}>{actDay.totalDuration}</p>
                                )}
                                <div className="flex items-center gap-1 mt-1 flex-wrap">
                                  {actDay.totalDist > 0 && (
                                    <span className="data-value text-[10px] hidden sm:inline" style={{ color: 'var(--color-text-muted)' }}>{parseFloat(actDay.totalDist).toFixed(1)} mi</span>
                                  )}
                                  <span className="data-value text-[10px] font-semibold" style={{ color: 'var(--color-good-text)' }}
                                    title={actDay.tssEstimated ? 'Estimated from duration (no power data)' : undefined}>{formatTss(actDay.totalTSS, actDay.tssEstimated)}<span className="hidden sm:inline"> TSS</span></span>
                                </div>
                              </div>
                            )}

                            {/* Planned — compact 1-line so user items fit below */}
                            {!actDay && session && !sessionOverrides?.[dateStr]?.skipped && (
                              <div className="rounded-lg px-2 py-1.5 flex items-center justify-between gap-1 cursor-pointer" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: '0.5px solid rgb(var(--rgb-ink) / 0.12)' }}
                                onClick={e => { e.stopPropagation(); onDaySelect(dateStr) }}
                                onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ dateStr, itemId: '__planned__', label: session.type, x: e.clientX, y: e.clientY }) }}>
                                <p className="text-xs font-semibold leading-none truncate" style={{ color: 'var(--color-text)' }}>{session.type}</p>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{session.duration}</span>
                                  {session?.adjusted && <span className="w-1.5 h-1.5 rounded-full" title="Adjusted" style={{ backgroundColor: 'var(--color-medium)' }} />}
                                </div>
                              </div>
                            )}

                            {/* Today's schedule blocks (work/family/etc from Overview) */}
                            {isToday && scheduleBlocks.length > 0 && (
                              <div className="flex flex-wrap gap-1 mb-1">
                                {scheduleBlocks.map(blk => {
                                  const blkColor = { work: 'var(--color-blue)', family: 'var(--color-faint)', school: 'var(--color-blue)', social: 'var(--color-faint)', commitment: 'var(--color-faint)' }[blk.type] ?? 'var(--color-text-muted)'
                                  return (
                                    <span key={blk.id} className="text-[9px] font-medium px-1.5 py-0.5 rounded"
                                      style={{ backgroundColor: tint(blkColor, 14), color: 'var(--color-text)' }}>
                                      {blk.label || blk.type}
                                    </span>
                                  )
                                })}
                              </div>
                            )}

                            {/* User-added items — each in its own mini-box */}
                            {(userWorkouts[dateStr] ?? []).map((w, wi2) => {
                              const color  = ITEM_TYPE_COLOR[w.type] ?? 'var(--color-blue)'
                              const bg     = w.type === 'gym'   ? 'rgb(var(--rgb-icon) / 0.08)'
                                           : w.type === 'event' ? 'rgb(var(--rgb-pink) / 0.06)'
                                           : w.type === 'plan'  ? 'rgb(var(--rgb-faint) / 0.08)'
                                           : 'rgb(var(--rgb-blue) / 0.07)'
                              const border = w.type === 'gym'   ? 'rgb(var(--rgb-icon) / 0.25)'
                                           : w.type === 'event' ? 'rgb(var(--rgb-pink) / 0.2)'
                                           : w.type === 'plan'  ? 'rgb(var(--rgb-faint) / 0.3)'
                                           : 'rgb(var(--rgb-blue) / 0.25)'
                              const label = w.name || (w.type === 'gym' ? 'Gym' : w.type === 'event' ? 'Event' : w.type === 'plan' ? 'Life Event' : 'Ride')
                              return (
                                <div key={wi2} className="rounded-lg px-1 sm:px-2 py-1.5 mt-1 cursor-pointer min-w-0"
                                  style={{ backgroundColor: bg, border: `0.5px solid ${border}` }}
                                  onClick={e => { e.stopPropagation(); onDaySelectItem(dateStr, w.id) }}
                                  onContextMenu={e => { e.preventDefault(); e.stopPropagation(); setContextMenu({ dateStr, itemId: w.id, item: w, label, x: e.clientX, y: e.clientY }) }}>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <SportIcon type={w.type} size={12} color={color} />
                                    <span className="text-xs font-medium truncate min-w-0" style={{ color }}>{label}</span>
                                    {w.planId && (
                                      <span className="ml-auto shrink-0 hidden sm:inline text-[11px] font-semibold px-1 rounded"
                                        style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}
                                        title={w.keySession ? 'Key session from your training plan' : 'From your training plan'}>
                                        {w.keySession ? '★ Plan' : 'Plan'}
                                      </span>
                                    )}
                                  </div>
                                  {w.tss > 0 && (
                                    <p className="data-value text-[10px] font-semibold mt-0.5" style={{ color }}>~{w.tss}<span className="hidden sm:inline"> TSS</span></p>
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
                                style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
                                +
                              </span>
                            </div>
                          </button>
                        )
                      })}
                      </div>

                      {/* Week total (hidden on a phone, where the seven days need the width) */}
                      <div className="hidden sm:flex flex-col justify-center gap-3" style={{ width: 112, paddingLeft: 12, backgroundColor: 'rgb(var(--rgb-ink) / 0.09)' }}>
                        {season && <SeasonWeekTag week={season} />}
                        {(planTSS > 0 || actTSS > 0 || userBikeMins > 0) && (
                          <>
                            <div>
                              <p className="text-[11px] mb-1" style={{ color: 'var(--color-text-muted)' }}>Plan</p>
                              {planSecs > 0 ? (
                                <>
                                  {planTSS > 0 && (
                                    <div className="flex items-baseline gap-0.5">
                                      <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{planTSS}</span>
                                      <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>TSS</span>
                                    </div>
                                  )}
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{(planSecs / 3600).toFixed(1)}</span>
                                    <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>h</span>
                                  </div>
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text-muted)' }}>—</span>
                                    <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>mi</span>
                                  </div>
                                </>
                              ) : (
                                <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>—</span>
                              )}
                            </div>
                            <div>
                              <p className="text-[11px] mb-1" style={{ color: 'var(--color-good-text)' }}>Actual</p>
                              {actSecs > 0 ? (
                                <>
                                  {actTSS > 0 && (
                                    <div className="flex items-baseline gap-0.5">
                                      <span className="data-value text-sm font-bold" style={{ color: 'var(--color-good-text)' }}>{actTSS}</span>
                                      <span className="text-[11px]" style={{ color: 'rgb(var(--rgb-good) / 0.6)' }}>TSS</span>
                                    </div>
                                  )}
                                  <div className="flex items-baseline gap-0.5">
                                    <span className="data-value text-sm font-bold" style={{ color: 'var(--color-good-text)' }}>{(actSecs / 3600).toFixed(1)}</span>
                                    <span className="text-[11px]" style={{ color: 'rgb(var(--rgb-good) / 0.6)' }}>h</span>
                                  </div>
                                  <div className="flex items-baseline gap-0.5">
                                    {actMiles > 0 ? (
                                      <span className="data-value text-sm font-bold" style={{ color: 'var(--color-good-text)' }}>{actMiles.toFixed(0)}</span>
                                    ) : (
                                      <span className="data-value text-sm font-bold" style={{ color: 'rgb(var(--rgb-good) / 0.4)' }}>—</span>
                                    )}
                                    <span className="text-[11px]" style={{ color: 'rgb(var(--rgb-good) / 0.6)' }}>mi</span>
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
          style={{ top: contextMenu.y, left: contextMenu.x, backgroundColor: 'var(--color-white)', boxShadow: '0 4px 20px rgb(var(--rgb-ink) / 0.18)', border: 'var(--border)', minWidth: 160 }}
          onClick={e => e.stopPropagation()}
        >
          <div className="px-3 py-2" style={{ borderBottom: 'var(--border)' }}>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--color-text-muted)' }}>{contextMenu.label}</p>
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
            style={{ color: 'var(--color-bad-text)', borderTop: contextMenu.itemId !== '__planned__' ? 'var(--border)' : 'none' }}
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
    </div>
  )
}
