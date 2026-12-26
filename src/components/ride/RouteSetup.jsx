import { useState } from 'react'
import { Route } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { distanceUnit, rideDistance } from '../../lib/units'
import { ROUTE_RIDE, readRideRoute } from '../../lib/ride/routeRide'
import { climbText } from './climbText'
import RouteElevation from './RouteElevation'

const muted = { color: 'var(--color-text-muted)' }

// Ride a route on a free ride (CIQ-305): pick a .gpx, read here and never uploaded.
export default function RouteSetup({ route, onRoute }) {
  const { profile: { units } } = useProfile()
  const [error, setError] = useState(null)
  const choose = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const read = file.size > ROUTE_RIDE.MAX_FILE ? { error: 'That file is too big.' }
      : await file.text().then(text => readRideRoute(text, file.name), () => ({ error: 'Couldn’t read that file.' }))
    setError(read.error ?? null)
    if (!read.error) onRoute(read)
  }
  return (
    <div className="space-y-2">
      <p className="text-[13px] font-semibold">Ride a route <span className="font-normal" style={muted}>(optional)</span></p>
      {route ? (
        <>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] min-w-0 truncate">{route.name} <span className="data-value" style={muted}>· {rideDistance(route.lengthM, units)} {distanceUnit(units)} · {climbText(route.climbM, units)} climbing</span></p>
            <button onClick={() => onRoute(null)} className="text-[12px] font-semibold shrink-0" style={{ color: 'var(--color-blue-text)' }}>Remove</button>
          </div>
          <RouteElevation route={route} />
          <p className="text-[12px]" style={muted}>A trainer that takes gradients follows the climbs as you ride. The route ends where the file does; keep riding if you like.</p>
        </>
      ) : (
        <>
          <p className="text-[12px]" style={muted}>Load a .gpx with elevation and ride its climbs. It stays on this device.</p>
          <label className="btn-ghost text-[13px] px-3 py-1.5 inline-flex items-center gap-1.5 cursor-pointer">
            <Route size={14} strokeWidth={1.75} /> Choose a .gpx
            <input type="file" accept=".gpx,application/gpx+xml" className="sr-only" onChange={choose} />
          </label>
        </>
      )}
      {error && <p role="alert" className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
