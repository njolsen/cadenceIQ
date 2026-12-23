const W = 360, H = 60

// The route's elevation, with the segment being marked shaded.
export default function ElevationStrip({ open, startM, endM }) {
  const { dist, elevations, length } = open
  const low = Math.min(...elevations), span = Math.max(20, Math.max(...elevations) - low)
  const x = m => (m / length) * W
  const y = e => H - 4 - ((e - low) / span) * (H - 8)
  const line = elevations.map((e, i) => `${i ? 'L' : 'M'}${x(dist[i]).toFixed(1)} ${y(e).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-14" role="img" aria-label="Elevation of the route, with the segment shaded">
      <rect x={x(startM)} y="0" width={Math.max(0, x(endM) - x(startM))} height={H} fill="rgb(var(--rgb-blue) / 0.15)" />
      <path d={line} fill="none" stroke="var(--color-navy)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
