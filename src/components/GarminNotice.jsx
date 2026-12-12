import { GARMIN_DERIVED, usesGarmin } from '../lib/garmin'

// Garmin's line under anything worked out partly from Garmin rides (CIQ-114): shown only when
// the rides it was built from (a list or a { date: [rides] } map) include a Garmin one.
export default function GarminNotice({ rides, onDark = false, className = '' }) {
  if (!usesGarmin(rides)) return null
  return (
    <p className={`text-[11px] ${className}`} style={{ color: onDark ? 'rgb(var(--rgb-white) / 0.6)' : 'var(--color-text-muted)' }}>
      {GARMIN_DERIVED}
    </p>
  )
}
