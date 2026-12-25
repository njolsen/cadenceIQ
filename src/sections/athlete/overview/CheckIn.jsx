import { CalendarDays } from 'lucide-react'
import { STRESS_OPTIONS, INJURY_OPTIONS, ILLNESS_OPTIONS } from './readiness'
import { levelPatch } from './timeOff'
import TimeOffCheck from './TimeOffCheck'

const soft = a => `rgb(var(--rgb-white) / ${a})`
const LIGHT = new Set(['mild', 'minor'])

// One reported item as a segmented control on navy: the picked option is lit, with a dot
// in the colour of what it costs (none: none).
function Choice({ label, options, value, onChange, disabled }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="text-[13px] sm:text-[12px] w-12 shrink-0" style={{ color: soft(0.6) }}>{label}</span>
      <div className="flex items-center rounded overflow-hidden" style={{ border: `1px solid ${soft(0.14)}` }}>
        {options.map(o => {
          const on = value === o.value
          const dot = o.value === 'none' ? null : LIGHT.has(o.value) ? 'var(--color-medium)' : 'var(--color-bad)'
          return (
            <button key={o.value} onClick={() => onChange(o.value)} disabled={disabled} aria-pressed={on}
              className="text-[13px] sm:text-[12px] px-2.5 sm:px-2 min-h-[44px] sm:min-h-0 sm:py-1 flex items-center gap-1.5 disabled:cursor-default"
              style={{ backgroundColor: on ? soft(0.14) : 'transparent', color: on ? 'var(--color-white)' : soft(0.6), fontWeight: on ? 600 : 400 }}>
              {on && dot && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dot }} />}
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// The check-in's element id: the body card's Tell us how you feel scrolls here (CIQ-239).
export const CHECK_IN_ID = 'check-in'

// How the rider is today (CIQ-122): stress, injury and illness, each taking readiness down
// at once, and the schedule behind the calendar's part. The most severe level of each asks a
// few questions for the time off (TimeOffCheck, CIQ-181). Past days show what was saved.
// day: the saved day; bookedHours: dayScores().bookedHours (0 reads Nothing booked); save(patch); onOpenSchedule().
export default function CheckIn({ day, bookedHours, readOnly, save, onOpenSchedule }) {
  return (
    <div id={CHECK_IN_ID} className="pt-4 scroll-mt-24" style={{ borderTop: `1px solid ${soft(0.12)}` }}>
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Choice label="Stress" options={STRESS_OPTIONS} value={day.stress ?? 'none'} onChange={v => save(levelPatch(day, 'stress', v))} disabled={readOnly} />
      <Choice label="Injury" options={INJURY_OPTIONS} value={day.injury ?? 'none'} onChange={v => save(levelPatch(day, 'injury', v))} disabled={readOnly} />
      <Choice label="Illness" options={ILLNESS_OPTIONS} value={day.illness ?? 'none'} onChange={v => save(levelPatch(day, 'illness', v))} disabled={readOnly} />
      <button onClick={onOpenSchedule} className="md:ml-auto min-h-[44px] md:min-h-0 flex items-center gap-1.5 text-[13px] md:text-[12px] font-semibold" style={{ color: 'var(--color-blue)' }}>
        <CalendarDays size={14} strokeWidth={1.75} />
        Schedule <span className="data-value font-normal" style={{ color: soft(0.7) }}>{bookedHours > 0 ? `${bookedHours} h booked` : 'Nothing booked'}</span>
      </button>
    </div>
    <TimeOffCheck day={day} save={save} readOnly={readOnly} />
    </div>
  )
}
