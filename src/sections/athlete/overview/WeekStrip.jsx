import { tint } from '../../../lib/colors'

// Kind colours follow the workout builder's zones: easy Z1, endurance / long Z2, hard Z4.
const KIND_COLOR = { rest: 'var(--color-faint)', easy: 'var(--zone-1)', endurance: 'var(--zone-2)', long: 'var(--zone-2)', hard: 'var(--zone-4)', gym: 'var(--color-icon)' }
const muted = { color: 'var(--color-text-muted)' }
// On a phone the seven cells are narrow: the kind instead of the session's name.
const SHORT = { rest: 'Rest', easy: 'Easy', endurance: 'Z2', long: 'Long', hard: 'Hard', gym: 'Gym', race: 'Race' }

function DayCell({ d }) {
  const color = KIND_COLOR[d.kind] ?? null
  let style = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }
  if (d.today) style = { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }
  else if (d.key) style = { border: '2px solid var(--color-blue)', color: 'var(--color-blue-text)' }
  else if (d.done && color) style = { backgroundColor: tint(color, 16) }
  else if (!d.past && d.planned) style = { border: '1px dashed var(--color-faint)' }
  const label = d.today ? 'today' : d.missed ? 'missed' : null
  return (
    <div className="rounded-lg px-1.5 py-2 flex flex-col items-center gap-0.5 text-center min-w-0" style={style}
      title={[d.label, d.sub].filter(Boolean).join(' · ') || 'Nothing planned'}>
      <span className="text-[11px] font-bold">{d.dow}</span>
      <span className="text-[11px] leading-tight w-full truncate" style={d.today ? undefined : d.label ? { color: 'var(--color-text)' } : muted}>
        {d.race && <span aria-hidden="true">⚑ </span>}
        <span className="hidden sm:inline">{d.label ?? '—'}</span>
        <span className="sm:hidden">{SHORT[d.kind] ?? d.label ?? '—'}</span>
        {d.key && <span className="hidden sm:inline"> ★</span>}
      </span>
      <span className="data-value text-[10px] leading-tight min-h-[13px]" style={d.today ? { color: 'rgb(var(--rgb-white) / 0.7)' } : muted}>
        {d.done && <span style={{ color: d.today ? 'var(--color-good)' : 'var(--color-good-text)' }}>✓ </span>}
        {d.sub ?? (label ?? '')}
      </span>
      {label && d.sub && <span className="text-[9px] uppercase tracking-wider" style={d.today ? { color: 'rgb(var(--rgb-white) / 0.7)' } : { color: 'var(--color-medium-text)' }}>{label}</span>}
    </div>
  )
}

// "Where this leaves the plan" (CIQ-84): the week around the day shown, Monday to Sunday,
// with the next race as the screen's one pink highlight and a line on next week.
// strip: weekStrip(); onOpenCalendar: switches to the calendar tab; onUploadPlan: opens the
// plan upload (CIQ-87) and onBuildPlan Build my plan (CIQ-92), given only while there's no training plan.
export default function WeekStrip({ strip, onOpenCalendar, onUploadPlan, onBuildPlan }) {
  const { days, planned, doneTss, plannedTss, nextWeek, race } = strip
  return (
    <div className="card px-5 py-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-3">
          <p className="section-title">{planned ? 'Where this leaves the plan' : 'This week'}</p>
          <span className="data-value text-[11px]" style={muted}>
            {doneTss}{plannedTss != null && ` / ${plannedTss}`} TSS
          </span>
        </div>
        {race && (
          <span className="text-[12px] font-bold rounded-full px-3 py-1" style={{ color: 'var(--color-pink-text)', backgroundColor: 'rgb(var(--rgb-pink) / 0.1)' }}>
            {race.days === 0 ? `Race day: ${race.name}` : <>{race.name} in <span className="data-value">{race.days}</span> day{race.days === 1 ? '' : 's'}</>}
          </span>
        )}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.map(d => <DayCell key={d.date} d={d} />)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px]" style={{ color: 'var(--color-icon)' }}>
          {planned ? nextWeek : 'Nothing planned this week: add sessions on the calendar and they show here.'}
        </p>
        <span className="flex items-center gap-4">
          {onBuildPlan && <button onClick={onBuildPlan} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Build my plan</button>}
          {onUploadPlan && <button onClick={onUploadPlan} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Upload my plan</button>}
          <button onClick={onOpenCalendar} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Open calendar →</button>
        </span>
      </div>
    </div>
  )
}
