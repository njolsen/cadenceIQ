import CoachThumbs from '../coach/CoachThumbs'
import { minutesText } from './todayPlan'
import { ROLE_LABEL } from './todayOptions'
import { takeReasons } from './coachTake'
import WorkoutShape from './WorkoutShape'

const muted = { color: 'var(--color-text-muted)' }

// The coach's call, the timeline's third step (CIQ-83, CIQ-193): its sentence, the reasons the
// steps above don't already give (takeReasons), and the coach's own version of the day when it
// differs from the three choices (Use coach's version), else which choice it agrees with.
export default function CoachTakePanel({ take, picked, busy, onPick, onUndo }) {
  const { sentence, option, matches, ai, date } = take
  const reasons = takeReasons(take)
  return (
    <div className="flex flex-col sm:flex-row sm:items-start gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[15px] leading-snug font-semibold">{sentence}</p>
        {reasons.length > 0 && <p className="text-[13px] leading-relaxed mt-1" style={muted}>{reasons.join(' ')}</p>}
        {!option && <p className="text-[12px] mt-1" style={muted}>Same as {ROLE_LABEL[matches]}.</p>}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {ai && <CoachThumbs kind="take" refKey={date} text={sentence} />}
        {option && (
          <div className="flex items-center gap-3">
            <div className="w-28 hidden sm:block"><WorkoutShape blocks={option.blocks} height={20} /></div>
            <div className="text-right">
              <p className="text-[13px] font-semibold">{option.name}</p>
              {option.minutes > 0 && <p className="data-value text-[12px]" style={muted}>{minutesText(option.minutes)} · ~{option.tss} TSS</p>}
            </div>
            {picked ? (
              <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
                Picked
                <button onClick={onUndo} disabled={busy} className="text-[12px] font-normal underline disabled:opacity-50" style={muted}>Undo</button>
              </span>
            ) : (
              <button onClick={() => onPick(option)} disabled={busy} className="btn-primary text-[13px] py-1.5 disabled:opacity-50">Use coach's version</button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
