import { tint } from '../../../lib/colors'
import { ZONE_LEGEND } from '../calendar/workout-builder/workoutMath'
import { minutesText } from './todayPlan'
import { ROLE_LABEL } from './todayOptions'
import WorkoutShape from './WorkoutShape'
import CoachTakePanel from './CoachTakePanel'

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
  const border = picked ? '1.5px solid var(--color-blue)' : middle ? '1px solid rgb(var(--rgb-blue) / 0.45)' : 'var(--border)'
  const weekOf = week?.plannedTss ? `of ${week.plannedTss} planned` : usualWeek ? `(usual ${usualWeek})` : null
  return (
    <div className="rounded-xl p-3.5 flex flex-col gap-1.5" style={{ border, backgroundColor: middle ? 'rgb(var(--rgb-blue) / 0.04)' : 'var(--color-surface)' }}>
      <div className="flex items-center gap-2">
        <span className="section-title" style={middle ? { color: 'var(--color-blue-text)' } : undefined}>{ROLE_LABEL[option.role]}</span>
        {option.planned && (
          <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>On your calendar</span>
        )}
      </div>
      {option.blocked ? (
        <>
          <p className="text-sm font-semibold leading-snug" style={muted}>Not today</p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.capped}</p>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold leading-snug">{option.name}</p>
          <WorkoutShape blocks={option.blocks} />
          <div className="flex flex-wrap items-center gap-1.5 min-h-[20px]">
            {option.minutes > 0 ? (
              <>
                <span className="data-value text-xs" style={muted}>{minutesText(option.minutes)}{option.tss != null && ` · ~${option.tss} TSS`}</span>
                {option.zones.map(z => (
                  <span key={z} className="data-value text-[10px] font-medium px-1.5 py-0.5 rounded"
                    style={{ backgroundColor: tint(ZONE_COLOR[z], 22), color: 'var(--color-text)' }}>{z}</span>
                ))}
              </>
            ) : <span className="text-xs" style={muted}>No ride</span>}
          </div>
          <p className="text-xs leading-relaxed" style={muted}>{option.why}</p>
          {option.note && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.note}</p>}
          {option.capped && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.capped}</p>}
          <div className="mt-auto pt-1.5 flex flex-col gap-0.5 text-[11px]" style={muted}>
            {option.tomorrowTsb != null && (
              <span title="Training stress balance tomorrow morning if you do this">
                Tomorrow's form <span className="data-value font-semibold" style={{ color: formTone(option.tomorrowTsb, form) }}>{signed(option.tomorrowTsb)}</span>
              </span>
            )}
            {option.weekTss != null && (
              <span title="Training stress this week, Monday through today, if you do this">
                Week <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{option.weekTss}</span>{weekOf && <> {weekOf}</>} TSS
              </span>
            )}
          </div>
          <div className="pt-1 flex items-center gap-2">
            {picked ? (
              <span className="ml-auto flex items-center gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--color-blue-text)' }}>✓ Picked</span>
                <button onClick={onUndo} disabled={busy} className="text-[11px] underline disabled:opacity-50" style={muted}>Undo</button>
              </span>
            ) : (
              <button onClick={() => onPick(option)} disabled={busy}
                className={`ml-auto text-xs font-semibold px-3 py-1 rounded-lg disabled:opacity-50 ${middle && !otherPicked ? 'btn-primary' : ''}`}
                style={middle && !otherPicked ? undefined : { color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.4)' }}>
                {otherPicked ? 'Switch to this' : 'Do this'}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// Today's choices (CIQ-79, CIQ-83): Easier / Plan says (or the coach's pick) / Push yourself,
// each with its shape, what it costs tomorrow and where it takes the week, and the coach's
// take beside them (below on a phone). "Do this" adds the workout to today's calendar and
// saves the pick with the day. A past day shows the advice and the pick saved with it.
export default function TodayOptions({ result, take, saved, choice, readOnly, logged, busy, onPick, onUndo }) {
  if (readOnly) {
    return (
      <div className="card px-5 py-3.5">
        <p className="section-title mb-1">Advice that day</p>
        {saved
          ? <p className="text-sm font-semibold">{saved.rec.label}</p>
          : <p className="text-sm" style={muted}>No advice was saved for this day.</p>}
        {choice && (
          <p className="text-xs mt-1" style={muted}>
            Picked <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{ROLE_LABEL[choice.option] ?? choice.option}</span>: {choice.label}{choice.minutes ? ` · ${minutesText(choice.minutes)}` : ''}
          </p>
        )}
      </div>
    )
  }
  const { options, form, last7Tss, usualWeek, week } = result
  return (
    <div className="card px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
        <p className="section-title">Today's choices</p>
        <p className="text-[11px]" style={muted}>
          {form != null && <>Form this morning <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{signed(form)}</span> · </>}
          <span className="data-value">{last7Tss ?? 0}</span> TSS last 7 days
          {usualWeek != null && <> (usual week <span className="data-value">{usualWeek}</span>)</>}
        </p>
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <div className="grid gap-3 sm:grid-cols-3">
          {options.map(o => {
            const picked = isPicked(choice, o)
            return (
              <OptionTile key={o.role} option={o} form={form} week={week} usualWeek={usualWeek} picked={picked}
                otherPicked={Boolean(choice) && !picked} busy={busy} onPick={onPick} onUndo={onUndo} />
            )
          })}
        </div>
        <CoachTakePanel take={take} picked={choice?.option === 'coach'} busy={busy} onPick={onPick} onUndo={onUndo} />
      </div>
      {!logged && (
        <p className="text-[11px] mt-2.5" style={muted}>Plan your day so the choices fit your schedule and how you feel.</p>
      )}
    </div>
  )
}
