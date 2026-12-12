import CoachThumbs from '../coach/CoachThumbs'
import { minutesText } from './todayPlan'
import { ROLE_LABEL } from './todayOptions'
import WorkoutShape from './WorkoutShape'

const soft = { color: 'rgb(var(--rgb-white) / 0.7)' }

// The coach's take beside today's choices (CIQ-83): a sentence, up to three reasons, and the
// coach's own version of the day when it differs from the three choices (Use coach's version).
export default function CoachTakePanel({ take, picked, busy, onPick, onUndo }) {
  const { sentence, reasons, option, matches, ai, date } = take
  return (
    <div className="rounded-xl p-4 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-surface)' }}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--color-blue)' }}>Coach's take{ai ? ' · AI coach' : ''}</p>
        {ai && <CoachThumbs kind="take" refKey={date} text={sentence} onDark />}
      </div>
      <p className="text-sm font-semibold leading-snug">{sentence}</p>
      {reasons.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {reasons.map(r => (
            <li key={r} className="text-xs leading-relaxed flex gap-2" style={soft}>
              <span aria-hidden="true" style={{ color: 'var(--color-blue)' }}>•</span><span>{r}</span>
            </li>
          ))}
        </ul>
      )}
      {option ? (
        <div className="mt-auto rounded-lg p-2.5 flex flex-col gap-1.5" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold">{option.name}</span>
            {option.minutes > 0 && <span className="data-value text-[11px]" style={soft}>{minutesText(option.minutes)} · ~{option.tss} TSS</span>}
          </div>
          <WorkoutShape blocks={option.blocks} height={22} dark />
          {picked ? (
            <span className="flex items-center gap-2 text-xs font-semibold">
              ✓ Picked
              <button onClick={onUndo} disabled={busy} className="text-[11px] font-normal underline disabled:opacity-50" style={soft}>Undo</button>
            </span>
          ) : (
            <button onClick={() => onPick(option)} disabled={busy} className="btn-primary text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-50">
              Use coach's version
            </button>
          )}
        </div>
      ) : (
        <p className="mt-auto text-[11px]" style={soft}>Same as <span className="font-semibold" style={{ color: 'var(--color-surface)' }}>{ROLE_LABEL[matches]}</span>.</p>
      )}
    </div>
  )
}
