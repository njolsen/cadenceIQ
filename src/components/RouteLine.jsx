import { routeShape, routeShapes } from '../lib/route'

const W = 360, H = 180

// A route drawn by CadenceIQ with no map behind it (CIQ-247): a ride's detail while the map
// loads or when it can't, and the feed's cards (CIQ-125). points: [[lat, lon]], north up; or
// pieces: several lists of them, for a shared route with its ends cut off (no start or finish
// markers then: a marker at the cut would say home is near).
// highlight: [[lat, lon]], a part of the route drawn over it (a segment, CIQ-251).
export default function RouteLine({ points, pieces, highlight }) {
  const shape = pieces ? null : routeShape(points, W, H, 10)
  const d = pieces ? routeShapes(pieces, W, H, 10) : shape?.d
  // Drawn in the same box as the route: as a second piece of it.
  const part = shape && highlight?.length > 1
    ? routeShapes([points, highlight], W, H, 10).slice(shape.d.length) : null
  if (!d) return null
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" role="img" aria-label="The route ridden">
      <path d={d} fill="none" stroke="var(--color-blue)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {part && <path d={part} fill="none" stroke="var(--color-navy)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {shape && <circle cx={shape.start[0]} cy={shape.start[1]} r="4" fill="var(--color-surface)" stroke="var(--color-navy)" strokeWidth="2" />}
      {shape && <circle cx={shape.end[0]} cy={shape.end[1]} r="4" fill="var(--color-navy)" />}
    </svg>
  )
}
