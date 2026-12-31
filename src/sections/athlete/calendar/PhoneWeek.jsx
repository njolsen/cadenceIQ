import { Clipboard, Plus, Star } from 'lucide-react'
import SportIcon from './SportIcon'
import DoneTick from './DoneTick'
import SeasonWeekTag from './SeasonWeekTag'
import { isCheckable } from './checkOff'
import PlanChecks from './PlanChecks'
import { dayPlan, planChecks, COMPLETION_LABEL, COMPLETION_TONE } from './planCompletion.js'
import { daySummary, itemMinutes, dayMinutes, shortMinutes, ITEM_TYPE_COLOR } from './calendarData'
import { itemLabel } from './weekEdit'
import { STATUS_LABEL } from '../overview/planAdjust'
import { toIsoDate } from '../../../lib/dates'
import { formatTss } from '../../../lib/tss'
import { rideDistanceText, distanceToDisplay, distanceUnit } from '../../../lib/units'
import { APP_LAYOUT } from '../../../lib/native'

const weekRange = days => {
  const f = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const a = days[0], b = days[days.length - 1]
  return a.getMonth() === b.getMonth() ? `${f(a)}–${b.getDate()}` : `${f(a)} – ${f(b)}`
}

const ROW = 'w-full min-h-[44px] flex items-center gap-2 text-left rounded px-2 py-1.5 min-w-0'

// One calendar week on a phone (CIQ-289): the week's totals on top, then each day as a row with its
// sessions in full (name, time, TSS, how it went), where seven 50 px columns can't hold words.
// Same data and handlers as the desktop grid (MonthView); a day with nothing is one short row.
export default function PhoneWeek({ weekDays, today, totals, season, target, units, userWorkouts, getDaySummary, timeOffNotes, copiedItem, booked,
  canClear, onClearWeek, onDaySelect, onDayAdd, onDaySelectItem, onPasteToDay, onActivitySelect, onToggleDone, drag, dragProps }) {
  const { planTSS, planSecs, actTSS, actSecs, actMiles } = totals
  return (
    <div className="flex-1 min-w-0" data-testid="phone-week">
      {/* The app (CIQ-308): the week's totals as one line */}
      {APP_LAYOUT ? (
        <div className="px-3 py-1.5 flex items-center gap-2" data-testid="week-line" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', borderBottom: 'var(--border)' }}>
          <p className="flex-1 min-w-0 truncate data-value text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
            <b style={{ color: 'var(--color-text)' }}>{weekRange(weekDays)}</b>
            {season && <> · {season.label}{season.phase === 'race' ? '' : ` ${season.blockWeek}`}</>}
            {(target?.tss ?? planTSS) > 0 ? <> · Plan {target?.tss ?? planTSS}</> : planSecs > 0 ? <> · Plan {(planSecs / 3600).toFixed(1)} h</> : null}
            {actSecs > 0 && <> · Ridden <b style={{ color: 'var(--color-good-text)' }}>{actTSS > 0 ? `${actTSS} TSS · ` : ''}{(actSecs / 3600).toFixed(1)} h</b></>}
          </p>
          {canClear && <button onClick={() => onClearWeek(toIsoDate(weekDays[0]))} className="shrink-0 text-[12px] underline" style={{ color: 'var(--color-text-muted)' }}>Clear</button>}
        </div>
      ) : (
      <div className="px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', borderBottom: 'var(--border)' }}>
        {(season || target) && <SeasonWeekTag week={season} target={target} />}
        <p className="data-value text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
          {planSecs > 0 || planTSS > 0
            ? <>Planned <b style={{ color: 'var(--color-text)' }}>{planTSS > 0 ? `${planTSS} TSS` : ''}{planTSS > 0 && planSecs > 0 ? ' · ' : ''}{planSecs > 0 ? `${(planSecs / 3600).toFixed(1)} h` : ''}</b></>
            : 'Nothing planned'}
          {actSecs > 0 && <> · Ridden <b style={{ color: 'var(--color-good-text)' }}>{actTSS > 0 ? `${actTSS} TSS · ` : ''}{(actSecs / 3600).toFixed(1)} h{actMiles > 0 ? ` · ${distanceToDisplay(actMiles, units)} ${distanceUnit(units)}` : ''}</b></>}
        </p>
        {canClear && <button onClick={() => onClearWeek(toIsoDate(weekDays[0]))} className="ml-auto min-h-[32px] text-[12px] underline" style={{ color: 'var(--color-text-muted)' }}>Clear week</button>}
      </div>
      )}

      {weekDays.map((date, di) => {
        const dateStr = toIsoDate(date)
        const prevStatus = di > 0 ? timeOffNotes[toIsoDate(weekDays[di - 1])]?.status : null
        const actDay = getDaySummary(dateStr)
        const notes = timeOffNotes[dateStr]
        const planned = (userWorkouts[dateStr] ?? []).filter(w => !notes?.cleared.includes(w.id) && !notes?.eased[w.id])
        const day = dayPlan(planned, actDay?.all ?? [], { past: dateStr < today })
        const looseDay = daySummary(day.loose)
        const items = userWorkouts[dateStr] ?? []
        const isToday = dateStr === today
        const totalMin = dayMinutes(actDay?.all, planned, Object.keys(day.done).filter(id => day.done[id].rides.length), { past: dateStr < today })
        const empty = !looseDay && items.length === 0 && !notes?.status
        return (
          <div key={dateStr} data-date={dateStr} className="flex items-start gap-1 px-2 py-1.5"
            style={{ borderBottom: 'var(--border)', backgroundColor: isToday ? 'rgb(var(--rgb-pink) / 0.04)' : 'var(--color-white)' }}>
            <button type="button" onClick={() => onDaySelect(dateStr)} aria-label={date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              className="w-11 shrink-0 min-h-[44px] flex flex-col items-center justify-center">
              <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
              <span className={`data-value text-sm font-bold${isToday ? ' w-6 h-6 rounded-full flex items-center justify-center text-xs' : ''}`}
                style={isToday ? { backgroundColor: 'var(--color-pink)', color: 'var(--color-white)' } : { color: 'var(--color-text)' }}>{date.getDate()}</span>
            </button>

            <div className="flex-1 min-w-0 flex flex-col justify-center min-h-[44px]">
              {empty && <button type="button" onClick={() => onDaySelect(dateStr)} aria-label="Open this day" className="min-h-[44px] text-left text-[13px] px-2" style={{ color: 'var(--color-text-muted)' }}>{booked[dateStr] > 0 ? `${booked[dateStr]} h booked` : ''}</button>}
              {notes?.status && notes.status !== prevStatus && <p className="px-2 text-[12px] font-semibold" style={{ color: 'var(--color-bad-text)' }}>{STATUS_LABEL[notes.status]}</p>}
              {notes?.movedIn.map(n => <p key={n} className="px-2 text-[12px] truncate" style={{ color: 'var(--color-text-muted)' }}>Moved here: {n}</p>)}

              {looseDay && (
                <button type="button" className={ROW} onClick={() => onActivitySelect?.(looseDay)}>
                  <SportIcon sport={looseDay.primary.sport} size={14} color="var(--color-text)" />
                  <span className="text-[14px] font-semibold truncate min-w-0">{looseDay.primary.sport}</span>
                  <span className="ml-auto shrink-0 data-value text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
                    {looseDay.totalDuration}{looseDay.totalDist > 0 ? ` · ${rideDistanceText(looseDay.totalDist, units)}` : ''} · <b style={{ color: 'var(--color-good-text)' }}>{formatTss(looseDay.totalTSS, looseDay.tssEstimated)} TSS</b>
                  </span>
                </button>
              )}

              {items.map(w => {
                const cleared = notes?.cleared.includes(w.id)
                const easedTo = notes?.eased[w.id]?.name
                const label = itemLabel(w)
                const color = ITEM_TYPE_COLOR[w.type] ?? 'var(--color-blue)'
                const entry = day.done[w.id]
                const done = entry?.completion ?? null
                const open = () => entry?.rides.length
                  ? onActivitySelect?.({ ...daySummary(entry.rides), planned: { workout: w, completion: done, edit: () => onDaySelectItem(dateStr, w.id) } })
                  : onDaySelectItem(dateStr, w.id)
                const mins = itemMinutes(w)
                // Races keep their date; done items stay on the day they were done (as in the grid).
                const movable = w.type !== 'event' && !w.done && !entry?.rides.length
                return (
                  <div key={w.id} className={`flex items-center min-w-0${movable ? ' select-none' : ''}`}
                    {...(movable ? dragProps(dateStr, w, label) : {})}
                    style={{ opacity: drag?.item.id === w.id ? 0.35 : 1, WebkitTouchCallout: 'none' }}>
                    {isCheckable(w) && onToggleDone && !cleared && <DoneTick done={w.done} label={label} size={18} onToggle={() => onToggleDone(dateStr, w)} />}
                    <button type="button" className={ROW} onClick={open} aria-label={done ? `${label}: ${COMPLETION_LABEL[done.level]}` : undefined}>
                      {!(isCheckable(w) && onToggleDone && !cleared) && <SportIcon type={w.type} size={14} color={color} />}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[14px] font-medium truncate" style={{ color: 'var(--color-text)', textDecoration: cleared ? 'line-through' : undefined }}>{label}</span>
                          {w.keySession && <Star size={13} strokeWidth={1.75} fill="currentColor" className="shrink-0" style={{ color: 'var(--color-icon)' }} aria-label="Key session" />}
                        </span>
                      {!cleared && !easedTo && !entry?.rides.length && (
                        <span className="block data-value text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
                          {mins > 0 ? shortMinutes(mins) : ''}{w.tss > 0 ? `${mins > 0 ? ' · ' : ''}~${w.tss} TSS` : ''}
                        </span>
                      )}
                        {entry?.rides.length > 0 && <PlanChecks full checks={planChecks(w, entry.rides)} className="text-[13px]" />}
                        {cleared && <span className="block text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Cleared for time off</span>}
                        {easedTo && <span className="block text-[12px]" style={{ color: 'var(--color-text-muted)' }}>Eased to {easedTo}</span>}
                        {done && <span className="block text-[12px] font-semibold" style={{ color: `var(--color-${COMPLETION_TONE[done.level]}-text)` }}>
                          {COMPLETION_LABEL[done.level]}{done.level !== 'missed' ? ` · ${Math.round(done.ratio * 100)}%` : ''}</span>}
                      </span>
                    </button>
                  </div>
                )
              })}
              {totalMin > 0 && (items.length + (looseDay ? 1 : 0)) > 1 && <p className="px-2 text-[12px] data-value" style={{ color: 'var(--color-text-muted)' }}>{shortMinutes(totalMin)} in the day</p>}
            </div>

            {copiedItem ? (
              <button type="button" data-testid="day-paste" onClick={() => onPasteToDay(dateStr)} aria-label={`Paste here on ${dateStr}`}
                className="w-11 h-11 shrink-0 rounded flex items-center justify-center" style={{ color: 'var(--color-blue-text)', border: '1px dashed rgb(var(--rgb-blue) / 0.35)' }}>
                <Clipboard size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" data-testid="day-add" onClick={() => onDayAdd(dateStr)}
                aria-label={`Add to ${date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`}
                className="w-11 h-11 shrink-0 rounded flex items-center justify-center" style={{ color: 'var(--color-blue-text)', border: '1px dashed rgb(var(--rgb-blue) / 0.35)' }}>
                <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
