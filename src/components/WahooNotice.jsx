import { WAHOO_ATTRIBUTION, WAHOO_URL, usesWahoo } from '../lib/wahoo'

// Wahoo's attribution (CIQ-255) under anything worked out partly from Wahoo rides, with a link to
// Wahoo: shown only when the rides it was built from (a list or a { date: [rides] } map) include one.
export default function WahooNotice({ rides, onDark = false, className = '' }) {
  if (!usesWahoo(rides)) return null
  const color = onDark ? 'rgb(var(--rgb-white) / 0.6)' : 'var(--color-text-muted)'
  return (
    <p className={`text-[11px] ${className}`} style={{ color }} data-testid="wahoo-notice">
      {WAHOO_ATTRIBUTION}{' '}
      <a href={WAHOO_URL} target="_blank" rel="noreferrer" className="underline" style={{ color }}>wahoofitness.com</a>
    </p>
  )
}
