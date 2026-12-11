import BRAND from './brandPaths.json'

// The CadenceIQ logo (CIQ-69): the crank mark (a C with a crank, blue and pink arcs) and the
// wordmark ('Cadence' + 'IQ' in blue), traced from the designer's artwork into paths
// (scripts/brand_trace.py → brandPaths.json) and filled with the palette tokens.
// height: in px. onDark: on navy, the navy parts turn white. markOnly: just the mark.
export default function Logo({ height = 28, onDark = false, markOnly = false, className = '' }) {
  const ink = onDark ? 'var(--color-white)' : 'var(--color-navy)'
  const [, , w, h] = (markOnly ? BRAND.markViewBox : BRAND.wordmarkViewBox).split(' ').map(Number)
  return (
    <svg role="img" aria-label="CadenceIQ" viewBox={markOnly ? BRAND.markViewBox : BRAND.wordmarkViewBox}
      height={height} width={Math.round((height * w) / h)} className={`block shrink-0 ${className}`}>
      <path fill={ink} d={BRAND.mark.navy} />
      <path fill="var(--color-blue)" d={BRAND.mark.blue} />
      <path fill="var(--color-pink)" d={BRAND.mark.pink} />
      {!markOnly && <path fill={ink} d={BRAND.lettering.navy} />}
      {!markOnly && <path fill="var(--color-blue)" d={BRAND.lettering.blue} />}
    </svg>
  )
}
