import { dim } from '../rideStyle'
import { STEP_RANGE } from '../../../lib/ride/stepAnalysis'

const SPAN = 0.3 // the gauge ends 30% under and over the target

// Power against the step's target as a balance: the green band is on target (±5% or 10 W, the same
// range the ride is judged by afterwards), the marker is the rider's last 3 seconds.
export default function TargetGauge({ power, target }) {
  if (target == null) return null
  const off = power != null ? (power - target) / target : null
  const spot = off == null ? null : 50 + Math.max(-1, Math.min(1, off / SPAN)) * 50
  const band = Math.max(STEP_RANGE.SHARE, STEP_RANGE.MIN_W / target) / SPAN * 50
  const on = off != null && Math.abs(power - target) <= Math.max(STEP_RANGE.MIN_W, target * STEP_RANGE.SHARE)
  const diff = power != null ? Math.round(power - target) : null
  const words = diff == null ? 'No power reading' : on ? 'On target' : diff > 0 ? `${diff} W over` : `${-diff} W under`
  return (
    <div className="w-full" role="img" aria-label={`Against target: ${words}`}>
      <div className="relative h-4 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.10)' }}>
        <span className="absolute inset-y-0 rounded-full" style={{ left: `${50 - band}%`, width: `${band * 2}%`, backgroundColor: 'rgb(var(--rgb-good) / 0.55)' }} />
        {spot != null && (
          <span className="absolute -inset-y-1.5 w-1.5 -ml-[3px] rounded-full motion-safe:transition-[left] duration-500"
            style={{ left: `${spot}%`, backgroundColor: 'var(--color-white)' }} />
        )}
      </div>
      <div className="flex justify-between text-[12px] mt-2" style={dim}>
        <span>Under</span>
        <span className="font-semibold text-[14px]" style={{ color: on ? 'var(--color-good)' : 'var(--color-white)' }}>{words}</span>
        <span>Over</span>
      </div>
    </div>
  )
}
