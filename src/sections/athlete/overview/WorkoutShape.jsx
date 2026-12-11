import { workoutSegments, zoneColor } from '../calendar/workout-builder/workoutMath'

// A workout's profile: one bar per segment, width by minutes, height by intensity, coloured
// by zone (the builder's colours). A rest day is a flat line.
export default function WorkoutShape({ blocks, height = 34, dark = false }) {
  const segs = workoutSegments(blocks)
  const total = segs.reduce((s, g) => s + g.dur, 0)
  if (!total) {
    return (
      <div className="flex items-end" style={{ height }} aria-label="Rest day">
        <div className="w-full rounded-full" style={{ height: 3, backgroundColor: dark ? 'rgb(var(--rgb-white) / 0.25)' : 'rgb(var(--rgb-ink) / 0.12)' }} />
      </div>
    )
  }
  return (
    <div className="flex items-end gap-px w-full" style={{ height }} aria-hidden="true">
      {segs.map((g, i) => (
        <div key={i} className="rounded-t-[2px]"
          style={{ flexGrow: g.dur, flexBasis: 0, height: `${Math.round(Math.min(1.2, Math.max(0.3, g.v)) / 1.2 * 100)}%`, backgroundColor: zoneColor(g.v) }} />
      ))}
    </div>
  )
}
