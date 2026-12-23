import { useMemo } from 'react'
import RouteMapBox from '../../components/RouteMapBox'
import { decodeRoute } from '../../lib/route'
import { isIndoorRide } from '../../lib/mergeActivities'

// Where an outdoor ride went (CIQ-247).
export default function RideRoute({ act }) {
  const points = useMemo(() => decodeRoute(act.route), [act.route])
  if (isIndoorRide(act) || points.length < 2) return null
  return (
    <div className="py-3" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <RouteMapBox points={points} />
    </div>
  )
}
