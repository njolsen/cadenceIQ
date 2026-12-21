import RemovePlan from './RemovePlan'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// The training plan, top right of the calendar (CIQ-121): its name, whether it was built in
// CadenceIQ or uploaded (a built plan has no source file), its week and next key session; or, with none, Build my
// plan and Upload my plan. plan: undefined while loading, null for none. With a plan, Remove plan
// (CIQ-213, RemovePlan.jsx).
export default function PlanBox({ plan, progress, workouts, activityByDate, today, onRemovePlan, onBuildPlan, onUploadPlan }) {
  if (plan === undefined) return null
  return (
    <div className="px-5 py-2.5 text-[13px] md:w-72 shrink-0 border-b md:border-b-0 md:border-l" style={{ borderColor: 'var(--color-line)' }}>
      <p className="label mb-0.5">Training plan</p>
      {plan ? (
        <>
          <p className="font-semibold truncate" title={plan.name}>{plan.name}</p>
          <p className="truncate" style={muted} title={plan.sourceFile ?? undefined}>
            {plan.sourceFile ? `Uploaded · ${plan.sourceFile}` : 'Built in CadenceIQ'}
            {progress?.status === 'active' && <> · week <span className="data-value">{progress.week}</span> of <span className="data-value">{progress.weeksCount}</span></>}
            {progress?.status === 'upcoming' && ' · starts soon'}
            {progress?.status === 'finished' && ' · finished'}
          </p>
          {progress?.nextKey && (
            <p className="truncate" style={muted} title={progress.nextKey.name}>
              Next key: <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{progress.nextKey.name}</span>{' '}
              {progress.nextKey.days === 0 ? 'today' : progress.nextKey.days === 1 ? 'tomorrow' : shortDate(progress.nextKey.date)}
            </p>
          )}
          {onRemovePlan && <RemovePlan plan={plan} workouts={workouts} activityByDate={activityByDate} today={today} onRemove={onRemovePlan} />}
        </>
      ) : (
        <div className="flex items-center gap-2 mt-1">
          <button onClick={onBuildPlan} className="btn-primary text-[13px] px-3 py-1">Build my plan</button>
          <button onClick={onUploadPlan} className="btn-ghost text-[13px] px-3 py-1 border-thin" style={{ color: 'var(--color-blue-text)' }}>Upload my plan</button>
        </div>
      )}
    </div>
  )
}
