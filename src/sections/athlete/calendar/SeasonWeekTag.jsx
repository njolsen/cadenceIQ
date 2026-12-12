import { PHASE_COLORS } from '../season/seasonPlan'

// The season plan's week in the calendar's Total column (CIQ-36): the block, its week number
// and the week's target TSS. week: one of seasonPlan().weeks.
export default function SeasonWeekTag({ week }) {
  return (
    <div title={`${week.label} week ${week.blockWeek} of ${week.blockWeeks}: ${week.focus}${week.edited ? ' (target edited)' : ''}`}>
      <p className="flex items-center gap-1 text-[11px] mb-0.5" style={{ color: 'var(--color-text-muted)' }}>
        <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: PHASE_COLORS[week.phase] }} />
        <span className="truncate">{week.label} {week.phase === 'race' ? '' : week.blockWeek}</span>
      </p>
      {week.tss != null ? (
        <div className="flex items-baseline gap-0.5">
          <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{week.tss}</span>
          <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>target</span>
        </div>
      ) : (
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{week.easeOff ? 'Easier week' : 'No target set'}</span>
      )}
    </div>
  )
}
