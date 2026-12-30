import { gradeText } from '../../../lib/ride/trainerMode'
import Tile from '../Tile'
import RideProfile from '../RideProfile'
import RideZones from '../RideZones'
import { dim, shade } from '../rideStyle'
import { zoneIndex } from '../../../lib/ride/rideZones'
import { clock, rideSummary } from '../../../lib/ride/ride'
import { segment } from '../../../lib/ride/trace'
import { zoneColor } from '../../../sections/athlete/calendar/workout-builder/workoutMath'

// Every number at once (CIQ-199): power, target, interval, body, averages, the rider's zones
// (CIQ-211) and the workout's shape. On a free ride (CIQ-228) the lap stands in for the interval.
export default function DashboardView({ ride, ftp, zones }) {
  const { where, target, live, stats, steps, length, t, open } = ride
  const sum = rideSummary(stats, ftp)
  const step = where.step
  const lap = open ? segment(ride.trace, ride.seg) : null
  const hrAt = zoneIndex(zones.hr, live.hr) // Z1 stays white: its grey reads as switched off
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <div className="col-span-2 row-span-2 grid">
          <Tile label="Power · 3 s" value={live.power3s != null ? Math.round(live.power3s) : null} unit="W" big
            accent={live.power3s != null && ftp > 0 ? zoneColor(live.power3s / ftp) : step ? zoneColor(step.v) : undefined}
            note={live.power != null ? `Now ${Math.round(live.power)} W` : null} />
        </div>
        {open && ride.mode === 'gradient' ? <Tile label="Gradient" value={gradeText(ride.grade)} />
          : open && ride.mode === 'resistance' ? <Tile label="Resistance" value={`${ride.level}%`} />
            : <Tile label={ride.ergActive ? 'Target (ERG)' : ride.feel ? 'Target (by feel)' : 'Target'} value={ride.free ? 'All out' : target ?? (step ? `${Math.round(step.v * ride.bias)}%` : open ? 'None' : null)} unit={target != null ? 'W' : null} />}
        {open ? <Tile label={`Lap ${ride.lap + 1}`} value={clock(lap.seconds)} /> : <Tile label="Interval left" value={step && !ride.done ? clock(where.left) : null} />}
        <Tile label="Cadence" value={live.cadence != null ? Math.round(live.cadence) : null} unit="rpm" />
        <Tile label="Heart rate" value={live.hr ?? null} unit="bpm" accent={hrAt ? zones.hr[hrAt].color : undefined} />
        <Tile label="Time" value={clock(t)} />
        {open ? <Tile label="Lap avg power" value={lap.avgPower} unit="W" /> : <Tile label="Time left" value={clock(length - t)} />}
        <Tile label="Avg power" value={sum.avgPower} unit="W" />
        <Tile label="Avg heart rate" value={sum.avgHr} unit="bpm" />
      </div>
      <RideZones zones={zones} live={live} target={target} inZone={ride.inZone} />
      {!open && (
        <div className="rounded-2xl p-3" style={shade}>
          <RideProfile steps={steps} length={length} t={t} />
          <div className="flex justify-between text-[12px] mt-1 data-value" style={dim}>
            <span>{clock(t)}</span><span>{clock(length)}</span>
          </div>
        </div>
      )}
    </>
  )
}
