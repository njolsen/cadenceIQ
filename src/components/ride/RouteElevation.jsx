// A route's elevation by distance (CIQ-305), with what's ridden filled and a line where you are.
// route = readRideRoute(); at = metres ridden | null before the start.
export default function RouteElevation({ route, at = null, height = 56, color = 'var(--color-blue)' }) {
  const low = Math.min(...route.ele)
  // At least 50 m of range, so a flat route looks flat.
  const range = Math.max(50, Math.max(...route.ele) - low)
  const pts = route.dist.map((d, i) => `${(d / route.lengthM * 1000).toFixed(1)},${(96 - (route.ele[i] - low) / range * 90).toFixed(1)}`)
  const x = at == null ? null : Math.min(1, at / route.lengthM) * 1000
  const area = `0,100 ${pts.join(' ')} 1000,100`
  return (
    <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="block w-full" style={{ height }} role="img"
      aria-label={at == null ? `Elevation of ${route.name}` : `${Math.round(x / 10)}% of ${route.name} ridden`}>
      <polygon points={area} fill={color} opacity="0.25" />
      {x != null && (
        <>
          <clipPath id="ridden"><rect width={x} height="100" /></clipPath>
          <polygon points={area} fill={color} opacity="0.55" clipPath="url(#ridden)" />
          <line x1={x} x2={x} y1="0" y2="100" stroke="var(--color-white)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </>
      )}
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
