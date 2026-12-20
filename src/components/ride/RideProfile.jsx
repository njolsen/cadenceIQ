import { zoneColor } from '../../sections/athlete/calendar/workout-builder/workoutMath'

// The workout's shape with where the rider is (CIQ-199): one bar per step, width by time, height
// by intensity, in zone colours; what's ridden is full, what's ahead faded, and a line marks now.
export default function RideProfile({ steps, length, t, height = 72 }) {
  if (!length) return null
  const at = Math.min(1, t / length)
  return (
    <div className="relative w-full" style={{ height }} role="img" aria-label={`Workout progress: ${Math.round(at * 100)}%`}>
      <div className="absolute inset-0 flex items-end gap-px">
        {steps.map(s => (
          <div key={s.index} className="rounded-t-[2px]"
            style={{
              flexGrow: s.dur, flexBasis: 0,
              height: `${Math.round(Math.min(1.2, Math.max(0.3, s.v)) / 1.2 * 100)}%`,
              backgroundColor: zoneColor(s.v),
              opacity: t >= s.end ? 0.9 : t >= s.start ? 1 : 0.35,
            }} />
        ))}
      </div>
      <div className="absolute top-0 bottom-0 w-0.5 -ml-px" style={{ left: `${at * 100}%`, backgroundColor: 'var(--color-white)' }} />
    </div>
  )
}
