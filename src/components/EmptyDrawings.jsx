// Small line drawings for empty screens (CIQ-301), in the style of equipment/GarageEmpty.jsx:
// grey line work, one pink and a few blue accents, tokens only, decorative (aria-hidden).
const BASE = { viewBox: '0 0 120 70', className: 'w-40 sm:w-48', fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const GROUND = <path d="M8 64 H112" stroke="var(--color-line)" strokeWidth="2" />

// A pulse trace across a heart: Health.
export function PulseDrawing() {
  return (
    <svg {...BASE}>
      {GROUND}
      <path d="M60 58 C26 38 30 12 48 12 C54 12 58 16 60 20 C62 16 66 12 72 12 C90 12 94 38 60 58 Z" stroke="var(--color-icon)" strokeWidth="2.4" />
      <path d="M14 36 H44 L50 24 L58 48 L64 30 L68 36 H106" stroke="var(--color-pink)" strokeWidth="2.4" />
      <circle cx="106" cy="36" r="2.2" fill="var(--color-blue)" />
    </svg>
  )
}

// A flask with a rising level: My Lab.
export function FlaskDrawing() {
  return (
    <svg {...BASE}>
      {GROUND}
      <g stroke="var(--color-icon)" strokeWidth="2.4">
        <path d="M50 8 H70 M54 8 V28 L38 54 C35 59 38 64 44 64 H76 C82 64 85 59 82 54 L66 28 V8" />
      </g>
      <path d="M43 50 H77" stroke="var(--color-blue)" strokeWidth="2.4" />
      <circle cx="56" cy="42" r="2.2" fill="var(--color-blue)" />
      <circle cx="66" cy="36" r="1.8" fill="var(--color-pink)" />
      <circle cx="62" cy="22" r="1.6" fill="var(--color-faint)" />
    </svg>
  )
}

// A calendar grid with today marked: Journal.
export function CalendarDrawing() {
  return (
    <svg {...BASE}>
      {GROUND}
      <rect x="24" y="10" width="72" height="50" rx="4" stroke="var(--color-icon)" strokeWidth="2.4" />
      <path d="M24 24 H96 M40 6 V14 M80 6 V14" stroke="var(--color-icon)" strokeWidth="2.4" />
      {[0, 1, 2, 3, 4].map(c => [0, 1].map(r => (
        <rect key={`${c}-${r}`} x={31 + c * 12.5} y={30 + r * 12} width="8" height="8" rx="1.5"
          fill={c === 3 && r === 1 ? 'var(--color-pink)' : 'rgb(var(--rgb-ink) / 0.08)'} />
      )))}
      <rect x="31" y="30" width="8" height="8" rx="1.5" fill="var(--color-blue)" />
    </svg>
  )
}

// A small group of riders: Social.
export function RidersDrawing() {
  return (
    <svg {...BASE}>
      {GROUND}
      <g stroke="var(--color-icon)" strokeWidth="2.4">
        <circle cx="26" cy="46" r="9" /><circle cx="48" cy="46" r="9" />
        <circle cx="72" cy="46" r="9" /><circle cx="94" cy="46" r="9" />
        <path d="M26 46 L35 30 H46 M48 46 L40 30 M72 46 L81 30 H92 M94 46 L86 30" />
      </g>
      <circle cx="36" cy="22" r="4" fill="var(--color-blue)" />
      <circle cx="82" cy="22" r="4" fill="var(--color-pink)" />
    </svg>
  )
}
