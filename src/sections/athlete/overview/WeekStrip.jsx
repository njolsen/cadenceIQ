import { CalendarClock, Check, Flag, Star } from 'lucide-react'
import { targetWords } from '../season/weekTarget'
import { tint } from '../../../lib/colors'

// Kind colours follow the workout builder's zones: easy Z1, endurance / long Z2, hard Z4.
const KIND_COLOR = { rest: 'var(--color-faint)', easy: 'var(--zone-1)', endurance: 'var(--zone-2)', long: 'var(--zone-2)', hard: 'var(--zone-4)', gym: 'var(--color-icon)', race: 'var(--color-pink)' }
const muted = { color: 'var(--color-text-muted)' }
// On a phone the seven cells are narrow: the kind instead of the session's name.
const SHORT = { rest: 'Rest', easy: 'Easy', endurance: 'Z2', long: 'Long', hard: 'Hard', gym: 'Gym', race: 'Race' }

// One day: a colour rule on top (solid once done, faint while planned), the day,
// the session and its numbers, then the hours booked on the day's schedule (CIQ-127). Today's
// name is navy and bold; the key session is starred.
function DayCell({ d, hours }) {
  const color = KIND_COLOR[d.kind] ?? 'var(--color-line)'
  const rule = d.done || d.today ? color : d.planned && !d.past ? tint(color, 40) : 'var(--color-line)'
  const missed = d.missed ? 'Missed' : null
  return (
    <div className="px-1 sm:px-2 pt-2 pb-1 flex flex-col gap-0.5 min-w-0"
      style={{ borderTop: `3px solid ${rule}`, backgroundColor: d.today ? 'rgb(var(--rgb-navy) / 0.04)' : undefined }}
      title={[d.label, d.sub, hours > 0 && `${hours} h booked`].filter(Boolean).join(' · ') || 'Nothing planned'}>
      <span className="text-[12px] flex items-center gap-1"
        style={d.today ? { color: 'var(--color-navy)', fontWeight: 700 } : { ...muted, fontWeight: 500 }}>
        {d.dow}
        {d.today && <span className="hidden sm:inline font-medium" style={muted}>today</span>}
      </span>
      <span className="text-[13px] leading-tight flex items-center gap-1 min-w-0" style={d.label ? { color: 'var(--color-text)' } : { color: 'var(--color-faint)' }}>
        {d.race && <Flag size={12} aria-hidden="true" className="shrink-0" style={{ color: 'var(--color-pink-text)' }} />}
        <span className="hidden sm:inline truncate">{d.label ?? '—'}</span>
        <span className="sm:hidden truncate">{SHORT[d.kind] ?? d.label ?? '—'}</span>
        {d.key && <Star size={11} aria-label="Key session" className="hidden sm:inline shrink-0" style={{ color: 'var(--color-blue-text)' }} />}
      </span>
      <span className="data-value text-[12px] leading-tight min-h-[15px] flex items-center gap-1" style={muted}>
        {d.done && <Check size={12} aria-label="Done" className="shrink-0" style={{ color: 'var(--color-good-text)' }} />}
        {d.sub ?? (missed ?? '')}
      </span>
      {missed && d.sub && <span className="text-[11px]" style={{ color: 'var(--color-medium-text)' }}>{missed}</span>}
      {hours > 0 && (
        <span className="data-value text-[11px] leading-tight flex items-center gap-1" style={{ color: 'var(--color-faint)' }}>
          <CalendarClock size={11} aria-hidden="true" className="hidden sm:inline shrink-0" />
          {hours}<span className="hidden sm:inline"> h booked</span><span className="sm:hidden">h</span>
        </span>
      )}
    </div>
  )
}

// "Where this leaves the plan" (CIQ-84): the week around the day shown, Monday to Sunday,
// with the next race as the screen's one pink highlight and a line on next week.
// strip: weekStrip(); booked: { date: hours } (useCalendars); onOpenCalendar: switches to the calendar tab, where a plan is built or
// uploaded (its header, CIQ-101; first offered at sign-in, CIQ-102).
export default function WeekStrip({ strip, booked = {}, onOpenCalendar }) {
  const { days, planned, doneTss, target, nextWeek, race } = strip
  const link = { color: 'var(--color-blue-text)' }
  return (
    <div className="card px-5 sm:px-7 py-4 flex flex-col gap-3" data-tour="week">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-baseline gap-3">
          <p className="section-title">{planned ? 'Where this leaves the plan' : 'This week'}</p>
          <span className="data-value text-[13px]" style={muted}>
            {doneTss}{target && ` / ${target.tss}`} TSS{target && <span className="font-ui"> · {targetWords(target)}</span>}
          </span>
        </div>
        {race && (
          <span className="text-[13px] font-semibold flex items-center gap-1.5" style={{ color: 'var(--color-pink-text)' }}>
            <Flag size={13} aria-hidden="true" />
            <span>{race.days === 0 ? `Race day: ${race.name}` : <>{race.name} in <span className="data-value">{race.days}</span> day{race.days === 1 ? '' : 's'}</>}</span>
          </span>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-3">
        {days.map(d => <DayCell key={d.date} d={d} hours={booked[d.date]} />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3" style={{ borderTop: 'var(--border)' }}>
        <p className="text-[13px]" style={muted}>
          {planned ? nextWeek : 'Nothing planned this week. Add sessions on the calendar and they show here.'}
        </p>
        <button onClick={onOpenCalendar} className="text-[13px] font-semibold" style={link}>Open calendar</button>
      </div>
    </div>
  )
}
