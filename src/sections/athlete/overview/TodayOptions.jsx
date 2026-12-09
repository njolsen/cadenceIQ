import { tint } from '../../../lib/colors'
import { ZONE_LEGEND } from '../calendar/workout-builder/workoutMath'
import { minutesText } from './todayPlan'
import { ROLE_LABEL } from './todayOptions'

const ZONE_COLOR = Object.fromEntries(ZONE_LEGEND.map(([color, name]) => [name, color]))
const muted = { color: 'var(--color-text-muted)' }
const signed = v => (v > 0 ? `+${v}` : `${v}`)
const TONE = { good: 'var(--color-good)', medium: 'var(--color-medium)', bad: 'var(--color-bad)', neutral: 'var(--color-faint)' }

// The inputs behind the advice and what would change it (CIQ-21).
function WhyPanel({ factors, changes }) {
  return (
    <div className="mt-3 pt-3 grid gap-3 sm:grid-cols-2" style={{ borderTop: 'var(--border)' }}>
      <div>
        <p className="section-title mb-1.5">Why this advice</p>
        <ul className="space-y-1">
          {factors.map(f => (
            <li key={f.text} className="flex items-start gap-2 text-xs">
              <span className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: TONE[f.tone] }} />
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      </div>
      {changes.length > 0 && (
        <div>
          <p className="section-title mb-1.5">What would change it</p>
          <ul className="space-y-1">
            {changes.map(c => (
              <li key={c} className="flex items-start gap-2 text-xs" style={muted}>
                <span className="shrink-0">→</span><span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function OptionTile({ option, picked, otherPicked, busy, onPick, onUndo }) {
  const balanced = option.role === 'balanced'
  const border = picked ? '1.5px solid var(--color-blue)' : balanced ? '1px solid rgb(var(--rgb-blue) / 0.45)' : 'var(--border)'
  return (
    <div className="rounded-xl p-3.5 flex flex-col gap-1.5" style={{ border, backgroundColor: balanced ? 'rgb(var(--rgb-blue) / 0.04)' : 'var(--color-surface)' }}>
      <div className="flex items-center gap-2">
        <span className="section-title">{ROLE_LABEL[option.role]}</span>
        {balanced && <span className="text-[10px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Advised</span>}
        {option.planned && (
          <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>On your calendar</span>
        )}
      </div>
      <p className="text-sm font-semibold leading-snug">{option.name}</p>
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
      {option.capped && <p className="text-xs leading-relaxed" style={{ color: 'var(--color-medium-text)' }}>{option.capped}</p>}
      <div className="mt-auto pt-1.5 flex items-center gap-2">
        {option.tomorrowTsb != null && (
          <span className="text-[11px]" style={muted} title="Training stress balance tomorrow morning if you do this">
            Tomorrow's form <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{signed(option.tomorrowTsb)}</span>
          </span>
        )}
        {picked ? (
          <span className="ml-auto flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--color-blue-text)' }}>✓ Picked</span>
            <button onClick={onUndo} disabled={busy} className="text-[11px] underline disabled:opacity-50" style={muted}>Undo</button>
          </span>
        ) : (
          <button onClick={() => onPick(option)} disabled={busy}
            className={`ml-auto text-xs font-semibold px-3 py-1 rounded-lg disabled:opacity-50 ${balanced && !otherPicked ? 'btn-primary' : ''}`}
            style={balanced && !otherPicked ? undefined : { color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.4)' }}>
            {otherPicked ? 'Switch to this' : 'Do this'}
          </button>
        )}
      </div>
    </div>
  )
}

// Today's three options (CIQ-79): conservative / balanced (the advice) / ambitious, each with
// what it costs tomorrow. "Do this" adds the workout to today's calendar and saves the pick
// with the day; below them, why the advice is what it is (CIQ-21). A past day shows the
// advice and the pick saved with it.
export default function TodayOptions({ result, saved, choice, readOnly, logged, why, busy, onPick, onUndo }) {
  if (readOnly) {
    return (
      <div className="card px-5 py-3.5">
        <p className="section-title mb-1">Advice that day</p>
        {saved
          ? <p className="text-sm font-semibold">{saved.rec.label}</p>
          : <p className="text-sm" style={muted}>No advice was saved for this day.</p>}
        {choice && (
          <p className="text-xs mt-1" style={muted}>
            Picked <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{ROLE_LABEL[choice.option].toLowerCase()}</span>: {choice.label}{choice.minutes ? ` · ${minutesText(choice.minutes)}` : ''}
          </p>
        )}
      </div>
    )
  }
  const { options, form, last7Tss, usualWeek } = result
  return (
    <div className="card px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
        <p className="section-title">Today's options</p>
        <p className="text-[11px]" style={muted}>
          {form != null && <>Form this morning <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{signed(form)}</span> · </>}
          <span className="data-value">{last7Tss ?? 0}</span> TSS last 7 days
          {usualWeek != null && <> (usual week <span className="data-value">{usualWeek}</span>)</>}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map(o => (
          <OptionTile key={o.role} option={o} picked={choice?.option === o.role} otherPicked={Boolean(choice) && choice.option !== o.role}
            busy={busy} onPick={onPick} onUndo={onUndo} />
        ))}
      </div>
      {why && <WhyPanel factors={why.factors} changes={why.changes} />}
      {!logged && (
        <p className="text-[11px] mt-2.5" style={muted}>Plan your day so the options fit your schedule and how you feel.</p>
      )}
    </div>
  )
}
