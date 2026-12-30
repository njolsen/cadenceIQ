import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, rideDistance, speedFromKmh, speedUnit } from '../../lib/units'
import { dim, shade } from './rideStyle'

// Speed, distance and average speed above every view (CIQ-273), worked out from power (lib/ride/speed.js).
export default function SpeedDistance({ ride }) {
  const { profile: { units } } = useProfile()
  const speed = v => (v == null ? '—' : speedFromKmh(v * 3.6, units).toFixed(1))
  const items = [
    ['Speed', speed(ride.speed), speedUnit(units)],
    ['Distance', ride.distanceM == null ? '—' : rideDistance(ride.distanceM, units), distanceUnit(units)],
    ['Avg speed', speed(ride.distanceM != null && ride.seconds ? ride.distanceM / ride.seconds : null), speedUnit(units)],
  ]
  return (
    <dl className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map(([label, value, unit]) => (
        <div key={label} className="rounded-2xl px-2 sm:px-3 py-2 text-center" style={shade}>
          <dt className="text-[13px]" style={dim}>{label}</dt>
          <dd className="data-value font-semibold leading-none mt-1 text-[28px] sm:text-[40px]" style={{ color: 'var(--color-white)' }}>
            {value}<span className="text-[13px] font-normal ml-1" style={dim}>{unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}
