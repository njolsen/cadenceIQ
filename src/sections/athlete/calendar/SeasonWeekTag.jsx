import { PHASE_COLORS } from '../season/seasonPlan'

// The week's block and target in the calendar's Total column (CIQ-36): the season plan's
// block and week number, and the week's one target (CIQ-141, weekTarget()): an uploaded
// plan's target replaces the season's, marked Plan. week: one of seasonPlan().weeks, or null;
// target: weekTarget() for the week (season or plan), or null.
export default function SeasonWeekTag({ week, target }) {
  const fromPlan = target?.source === 'plan'
  return (
    <div title={week ? `${week.label} week ${week.blockWeek} of ${week.blockWeeks}: ${week.focus}${week.edited ? ' (target edited)' : ''}${fromPlan ? `; target from your plan (${target.label})` : ''}` : target?.label}>
      {week && (
        <p className="flex items-center gap-1 text-[11px] mb-0.5" style={{ color: 'var(--color-text-muted)' }}>
          <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: PHASE_COLORS[week.phase] }} />
          <span className="truncate">{week.label} {week.phase === 'race' ? '' : week.blockWeek}</span>
        </p>
      )}
      {target ? (
        <div className="flex items-baseline gap-0.5">
          <span className="data-value text-sm font-bold" style={{ color: 'var(--color-text)' }}>{target.tss}</span>
          <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>{fromPlan ? 'Plan target' : 'target'}</span>
        </div>
      ) : (
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{week?.easeOff ? 'Easier week' : 'No target set'}</span>
      )}
    </div>
  )
}
