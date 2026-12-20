import SportIcon from './SportIcon'
import PlanCompletion from './PlanCompletion'
import { COMPLETION_TONE } from './planCompletion'
import { formatTss } from '../../../lib/tss'
import { garminLabel, fromGarmin } from '../../../lib/garmin'

// A planned ride that was ridden, as one item on the calendar (CIQ-210): the workout's name, what
// was ridden against the plan, and how it went, tinted by it. ride = daySummary() of the rides that
// count for it. Clicking opens the ride's detail with the plan on top.
export default function CompletedPlanCard({ workout, label, ride, completion, onOpen, onContextMenu }) {
  const tone = COMPLETION_TONE[completion.level]
  const garmin = ride.all.find(fromGarmin)
  return (
    <div className="rounded-lg px-1 sm:px-2 py-1.5 mt-1 cursor-pointer min-w-0 flex flex-col"
      style={{ backgroundColor: `rgb(var(--rgb-${tone}) / 0.08)`, border: `0.5px solid rgb(var(--rgb-${tone}) / 0.45)` }}
      aria-label={`${label}: ${completion.level === 'plan' ? 'To plan' : completion.level === 'some' ? 'Partly' : 'Off plan'}`}
      onClick={e => { e.stopPropagation(); onOpen() }}
      onContextMenu={onContextMenu}>
      <div className="flex items-center gap-1.5 min-w-0">
        <SportIcon type={workout.type} size={12} color="var(--color-text)" />
        <span className="text-xs font-semibold truncate min-w-0" style={{ color: 'var(--color-text)' }}>{label}</span>
      </div>
      {garmin && <p className="text-[9px] sm:text-[10px] leading-tight truncate mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{garminLabel(garmin)}</p>}
      <p className="data-value text-[11px] sm:text-sm font-bold leading-tight mt-1" style={{ color: 'var(--color-text)' }}>{ride.totalDuration}</p>
      <p className="data-value text-[10px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
        <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{formatTss(ride.totalTSS, ride.tssEstimated)}</span>
        {workout.tss > 0 && <span> / {Math.round(workout.tss)}</span>}
        <span className="hidden sm:inline"> TSS</span>
      </p>
      <PlanCompletion completion={completion} />
    </div>
  )
}
