// A rider on a bike, drawn in code for the Terrain view: wheels on the ground at y 0, facing right.
// cadence turns the cranks (still with reduced motion); ghost = the plan's rider, outlined.
export default function Rider({ cadence = 0, ghost = false }) {
  const line = ghost ? 'rgb(var(--rgb-white) / 0.45)' : 'var(--color-white)'
  const turn = cadence > 0 ? { animationDuration: `${(60 / cadence).toFixed(2)}s`, transformOrigin: '0px -9px' } : {}
  return (
    <g fill="none" stroke={line} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={ghost ? '3 4' : undefined}>
      <circle cx="-15" cy="-10" r="10" /><circle cx="16" cy="-10" r="10" />
      <path d="M-15 -10 L-7 -25 L11 -26 L0 -9 L-15 -10 M-7 -25 L0 -9 M11 -26 L16 -10 M10 -30 L16 -31" />
      <path d="M-8 -29 L0 -9" strokeWidth="1.6" />
      <g className={cadence > 0 ? 'motion-safe:animate-spin' : ''} style={turn}><path d="M-5 -9 L5 -9" stroke={ghost ? line : 'var(--color-pink)'} strokeWidth="3" /></g>
      <path d="M-8 -31 L5 -44 L14 -32" stroke={ghost ? line : 'var(--color-blue)'} strokeWidth="5" />
      <path d="M-8 -31 L2 -21 L0 -9" strokeWidth="3.6" />
      <circle cx="10" cy="-49" r="4.6" fill={ghost ? 'none' : line} />
    </g>
  )
}
