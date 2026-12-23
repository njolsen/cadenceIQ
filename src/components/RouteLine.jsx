import { routeShape } from '../lib/route'

const W = 360, H = 180

// A route drawn by CadenceIQ with no map behind it (CIQ-247): a ride's detail while the map
// loads or when it can't, and later the feed's cards (CIQ-125). points: [[lat, lon]], north up.
export default function RouteLine({ points }) {
  const shape = routeShape(points, W, H, 10)
  if (!shape) return null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label="The route ridden">
      <path d={shape.d} fill="none" stroke="var(--color-blue)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={shape.start[0]} cy={shape.start[1]} r="4" fill="var(--color-surface)" stroke="var(--color-navy)" strokeWidth="2" />
      <circle cx={shape.end[0]} cy={shape.end[1]} r="4" fill="var(--color-navy)" />
    </svg>
  )
}
