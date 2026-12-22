import RemovePlan from './RemovePlan'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// The training plan's line in the calendar header (CIQ-121; one line under the season's weeks since
// CIQ-225, no box): its name, whether it was built in CadenceIQ or uploaded (a built plan has no
// source file), its week, its next key session and Remove plan (CIQ-213, RemovePlan.jsx); or, with
// none, Build my plan and Upload my plan. plan: undefined while loading, null for none.
export default function PlanBox({ plan, progress, workouts, activityByDate, today, onRemovePlan, onBuildPlan, onUploadPlan }) {
  if (plan === undefined) return null
  if (!plan) {
    return (
      <div className="flex flex-wrap items-center gap-2 mt-2 text-[13px]">
        <span style={muted} className="mr-1">No training plan</span>
        <button onClick={onBuildPlan} className="btn-primary text-[13px] px-3 py-1">Build my plan</button>
        <button onClick={onUploadPlan} className="btn-ghost text-[13px] px-3 py-1 border-thin" style={{ color: 'var(--color-blue-text)' }}>Upload my plan</button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 mt-2 text-[13px]" role="group" aria-label="Training plan">
      <span className="font-semibold truncate max-w-full md:max-w-[22rem]" title={plan.name}>{plan.name}</span>
      <span className="truncate max-w-full md:max-w-[24rem]" style={muted} title={plan.sourceFile ?? undefined}>
        {progress?.status === 'active' && <>Week <span className="data-value">{progress.week}</span> of <span className="data-value">{progress.weeksCount}</span> · </>}
        {progress?.status === 'upcoming' && 'Starts soon · '}
        {progress?.status === 'finished' && 'Finished · '}
        {plan.sourceFile ? `Uploaded · ${plan.sourceFile}` : 'Built in CadenceIQ'}
      </span>
      {progress?.nextKey && (
        <span className="truncate max-w-full" style={muted} title={progress.nextKey.name}>
          Next key: <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{progress.nextKey.name}</span>{' '}
          {progress.nextKey.days === 0 ? 'today' : progress.nextKey.days === 1 ? 'tomorrow' : shortDate(progress.nextKey.date)}
        </span>
      )}
      {onRemovePlan && <RemovePlan plan={plan} workouts={workouts} activityByDate={activityByDate} today={today} onRemove={onRemovePlan} />}
    </div>
  )
}
