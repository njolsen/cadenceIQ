import { ZONE_LEGEND } from '../calendar/workout-builder/workoutMath'
import { targetWords } from '../season/weekTarget'
import { minutesText } from './todayPlan'
import { ROLE_LABEL } from './todayOptions'
import WorkoutShape from './WorkoutShape'
import RideItButton from '../../../components/ride/RideItButton'
import { rideable, startRide } from '../../../lib/ride/ride'
import { todayIso } from '../../../lib/dates'

const ZONE_COLOR = Object.fromEntries(ZONE_LEGEND.map(([color, name]) => [name, color]))
const muted = { color: 'var(--color-text-muted)' }
const signed = v => (v > 0 ? `+${v}` : `${v}`)
// Picks saved before CIQ-83 (conservative / balanced / ambitious) still show on their tile.
const LEGACY = { conservative: 'easier', balanced: 'middle', ambitious: 'push' }
const slot = role => (role === 'plan' || role === 'pick' ? 'middle' : role)
const isPicked = (choice, o) => Boolean(choice) && (choice.option === o.role || LEGACY[choice.option] === slot(o.role))

// Tomorrow's form in amber or red when the choice drops it a lot, or deep.
function formTone(tomorrow, today) {
  const drop = today != null ? tomorrow - today : 0
  if (tomorrow <= -30 || drop <= -15) return 'var(--color-bad-text)'
  if (tomorrow <= -20 || drop <= -8) return 'var(--color-medium-text)'
  return 'var(--color-text)'
}

function OptionTile({ option, form, week, usualWeek, picked, otherPicked, busy, onPick, onUndo }) {
  const middle = option.role === 'plan' || option.role === 'pick'
  const weekOf = week?.target ? `of ${week.target.tss} ${targetWords(week.target)}` : usualWeek ? `(usual ${usualWeek})` : null
  // A column of the panel: the middle choice (or the picked one) carries a blue rule on top.
  const rule = picked ? 'var(--color-blue)' : middle ? 'rgb(var(--rgb-blue) / 0.5)' : 'transparent'
  return (
    <div className="pt-3 pb-4 sm:px-4 first:sm:pl-0 last:sm:pr-0 flex flex-col gap-1.5">
      <div className="h-0.5 -mt-3 mb-2.5" style={{ backgroundColor: rule }} />
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-semibold" style={{ color: middle ? 'var(--color-blue-text)' : 'var(--color-text-muted)' }}>{ROLE_LABEL[option.role]}</span>
        {option.planned && <span className="ml-auto text-[12px]" style={{ color: 'var(--color-text-muted)' }}>On your calendar</span>}
      </div>
      {option.blocked ? (
        <>
          <p className="text-sm font-semibold leading-snug" style={muted}>Not today</p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.capped}</p>
        </>
      ) : (
        <>
          <p className="text-[16px] font-semibold leading-snug">{option.name}</p>
          <WorkoutShape blocks={option.blocks} />
          <div className="flex flex-wrap items-center gap-1.5 min-h-[20px]">
            {option.minutes > 0 ? (
              <>
                <span className="data-value text-[13px] font-semibold">{minutesText(option.minutes)}</span>
                {option.tss != null && <span className="data-value text-[13px]" style={muted}>~{option.tss} TSS</span>}
                <span className="flex items-center gap-1 ml-1">
                  {option.zones.map(z => (
                    <span key={z} className="data-value text-[11px] font-semibold flex items-center gap-1" style={muted}>
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: ZONE_COLOR[z] }} />{z}
                    </span>
                  ))}
                </span>
              </>
            ) : <span className="text-xs" style={muted}>No ride</span>}
          </div>
          <p className="text-[13px] leading-relaxed" style={muted}>{option.why}</p>
          {option.note && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.note}</p>}
          {option.capped && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.capped}</p>}
          <div className="mt-auto pt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[12px]" style={muted}>
            {option.tomorrowTsb != null && (
              <span title="Training stress balance tomorrow morning if you do this">
                Tomorrow's form <span className="data-value font-semibold" style={{ color: formTone(option.tomorrowTsb, form) }}>{signed(option.tomorrowTsb)}</span>
              </span>
            )}
            {option.weekTss != null && (
              <span title="Training stress this week, Monday through today, if you do this">
                Week <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{option.weekTss}</span>{weekOf && <> {weekOf}</>}
              </span>
            )}
          </div>
          <div className="pt-2 flex items-center gap-2">
            {picked ? (
              <span className="flex items-center gap-2">
                <span className="text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Picked for today</span>
                <button onClick={onUndo} disabled={busy} className="text-[12px] underline disabled:opacity-50" style={muted}>Undo</button>
              </span>
            ) : (
              <button onClick={() => onPick(option)} disabled={busy}
                className={`text-[13px] font-semibold px-3 py-1.5 rounded disabled:opacity-50 ${middle && !otherPicked ? 'btn-primary' : ''}`}
                style={middle && !otherPicked ? undefined : { color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.4)' }}>
                {otherPicked ? 'Switch to this' : 'Do this'}
              </button>
            )}
            {rideable(option) && <RideItButton compact onClick={() => startRide({ name: option.name, blocks: option.blocks, tss: option.tss, date: todayIso() })} />}
          </div>
        </>
      )}
    </div>
  )
}

// Today's choices (CIQ-79, CIQ-83): the day's timeline first (CIQ-193: yesterday → this morning
// → the coach's call), then Easier / Plan says (or the coach's pick) / Push yourself, each with
// its shape, what it costs tomorrow and where it takes the week. "Do this" adds the workout to
// today's calendar and saves the pick with the day. A past day shows the timeline, then the
// advice and the pick saved with it. timeline: the <DayTimeline> for the day.
export default function TodayOptions({ timeline, result, saved, choice, readOnly, busy, onPick, onUndo }) {
  if (readOnly) {
    return (
      <div className="card px-5 sm:px-7 pt-4 pb-3.5">
        <p className="section-title mb-3">That day</p>
        {timeline}
        <div className="pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[13px] font-semibold mb-0.5" style={muted}>Advice that day</p>
          {saved
            ? <p className="text-sm font-semibold">{saved.rec.label}</p>
            : <p className="text-sm" style={muted}>No advice was saved for this day.</p>}
          {choice && (
            <p className="text-xs mt-1" style={muted}>
              Picked <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{ROLE_LABEL[choice.option] ?? choice.option}</span>: {choice.label}{choice.minutes ? ` · ${minutesText(choice.minutes)}` : ''}
            </p>
          )}
        </div>
      </div>
    )
  }
  const { options, form, usualWeek, week } = result
  return (
    <div className="card px-5 sm:px-7 pt-4">
      {/* The last 7 days against the usual week is the coach's reason now (CIQ-193), said once. */}
      <p className="section-title mb-3">Today</p>
      {timeline}
      <div data-tour="choices" className="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x" style={{ borderTop: 'var(--border)', borderColor: 'var(--color-border)' }}>
        {options.map(o => {
          const picked = isPicked(choice, o)
          return (
            <OptionTile key={o.role} option={o} form={form} week={week} usualWeek={usualWeek} picked={picked}
              otherPicked={Boolean(choice) && !picked} busy={busy} onPick={onPick} onUndo={onUndo} />
          )
        })}
      </div>
    </div>
  )
}
