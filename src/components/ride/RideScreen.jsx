import FuelReminder from './FuelReminder'
import FuelTracker from './FuelTracker'
import RideControls from './RideControls'
import RideNotices from './RideNotices'
import RouteProgress from './RouteProgress'
import SpeedDistance from './SpeedDistance'
import { dim } from './rideStyle'
import { clock, stepLabel } from '../../lib/ride/ride'
import { VIEWS } from './views'

// The ride itself (CIQ-199), on navy and big enough to read from the saddle: where you are, what
// needs attention, the view the rider picked (CIQ-229, views/), the fuel bottle (CIQ-226) and the
// controls. children = a test's own panel (the lactate and critical power tests).
export default function RideScreen({ ride, ftp, zones, fuel, view, onMenu, children }) {
  const { where, steps, open } = ride
  // A free step (the critical power test's efforts, CIQ-218) has no target: it's all out, ERG off.
  const label = st => (ride.freeSteps.includes(st.index) ? 'all out, ERG off' : stepLabel(st, ftp, ride.bias))
  const step = where.step
  const { View } = VIEWS.find(v => v.key === view)
  return (
    <div className="max-w-5xl mx-auto w-full p-3 sm:p-6 flex flex-col gap-3 sm:gap-4">
      {!open && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-[15px] font-semibold" style={{ color: 'var(--color-white)' }}>
            Step {step ? step.index + 1 : '—'} of {steps.length}
            {step && <span className="ml-2 font-normal" style={dim}>{label(step)}</span>}
          </p>
          {where.next && <p className="text-[13px]" style={dim}>Next: {clock(where.next.dur)} {ride.freeSteps.includes(where.next.index) ? '' : 'at '}{label(where.next)}</p>}
        </div>
      )}
      <FuelReminder fuel={fuel} />
      {children}
      <RideNotices ride={ride} onMenu={onMenu} />
      {ride.route && <RouteProgress route={ride.route} distanceM={ride.distanceM} grade={ride.grade} />}
      <SpeedDistance ride={ride} />
      <View ride={ride} ftp={ftp} zones={zones} />
      <FuelTracker fuel={fuel} />
      <RideControls ride={ride} />
    </div>
  )
}
