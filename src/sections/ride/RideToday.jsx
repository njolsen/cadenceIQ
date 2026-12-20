import { useAuth } from '../../context/AuthContext'
import { useLoad } from '../../hooks/useLoad'
import { loadWorkouts } from '../../services/workoutsApi'
import { todayIso } from '../../lib/dates'
import { formatTss } from '../../lib/tss'
import WorkoutShape from '../athlete/overview/WorkoutShape'
import { plannedWorkout, minutesText } from '../athlete/overview/todayPlan'

const muted = { color: 'var(--color-text-muted)' }

// Today's planned bike workouts on the Ride page (CIQ-207): what the rider is about to ride.
// Ride it now (the trainer holding each step's watts) comes with CIQ-199.
export default function RideToday() {
  const { user } = useAuth()
  const today = todayIso()
  const userId = user?.id ?? null
  const load = useLoad(`${userId}|${today}`, () => loadWorkouts(userId))
  const bikes = (load.value?.workouts?.[today] ?? []).filter(w => w.type === 'bike')

  return (
    <section aria-label="Today's workout" className="card p-4 space-y-2.5">
      <p className="section-title">Today's workout</p>
      {load.status === 'loading' && <p className="text-[12px]" style={muted}>Loading today's workout…</p>}
      {load.status === 'error' && (
        <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>
          Couldn't load your workouts. <button className="underline" onClick={load.reload}>Retry</button>
        </p>
      )}
      {load.status === 'ready' && !bikes.length && (
        <p className="text-[12px]" style={muted}>No bike workout planned today. Add one in the calendar or pick one of today's choices on the Overview.</p>
      )}
      {bikes.map(w => {
        const p = plannedWorkout(w)
        return (
          <div key={w.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] font-medium">{w.name || 'Bike workout'}</p>
              <p className="data-value text-[12px] whitespace-nowrap" style={muted}>
                {p.minutes ? minutesText(p.minutes) : '—'}{p.tss != null ? ` · ${formatTss(p.tss)} TSS` : ''}
              </p>
            </div>
            {w.blocks?.length > 0 && <WorkoutShape blocks={w.blocks} height={30} />}
          </div>
        )
      })}
      {load.status === 'ready' && bikes.length > 0 && (
        <p className="text-[11px]" style={muted}>Riding it here, with your trainer holding each interval's watts, is coming next.</p>
      )}
    </section>
  )
}
