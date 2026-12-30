import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, rideDistance } from '../../lib/units'
import { climbLeft } from '../../lib/ride/routeRide'
import { gradeText } from '../../lib/ride/trainerMode'
import { climbText } from './climbText'
import RouteElevation from './RouteElevation'
import { dim, shade } from './rideStyle'

// Where you are on the route (CIQ-305), above every view: the gradient now, what's left.
export default function RouteProgress({ route, distanceM, grade }) {
  const { profile: { units } } = useProfile()
  const at = distanceM ?? 0
  const left = Math.max(0, route.lengthM - at)
  return (
    <section aria-label="Route" className="rounded-2xl px-3 py-2" style={shade}>
      <p className="text-[13px] flex flex-wrap items-baseline justify-between gap-x-4" style={dim}>
        <span className="data-value text-[22px] font-semibold" style={{ color: 'var(--color-white)' }}>{gradeText(grade)}</span>
        <span className="data-value">{left > 0 ? `${rideDistance(left, units)} ${distanceUnit(units)} and ${climbText(climbLeft(route, at), units)} climbing left` : 'Route finished · ride on if you like'}</span>
      </p>
      <RouteElevation route={route} at={at} />
    </section>
  )
}
