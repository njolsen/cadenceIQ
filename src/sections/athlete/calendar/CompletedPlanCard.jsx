import SportIcon from './SportIcon'
import PlanCompletion from './PlanCompletion.jsx'
import PlanChecks from './PlanChecks'
import { COMPLETION_TONE, COMPLETION_LABEL, planChecks } from './planCompletion.js'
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
      aria-label={`${label}: ${COMPLETION_LABEL[completion.level]}`}
      onClick={e => { e.stopPropagation(); onOpen() }}
      onContextMenu={onContextMenu}>
      <div className="flex items-center gap-1.5 min-w-0">
        <SportIcon type={workout.type} size={12} color="var(--color-text)" />
        <span className="text-xs font-semibold truncate min-w-0" style={{ color: 'var(--color-text)' }}>{label}</span>
      </div>
      {garmin && <p className="text-[9px] sm:text-[10px] leading-tight truncate mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{garminLabel(garmin)}</p>}
      <PlanCompletion completion={completion} />
      <PlanChecks checks={planChecks(workout, ride.all)} className="mt-1 text-[10px] sm:text-[11px] leading-snug" />
    </div>
  )
}
