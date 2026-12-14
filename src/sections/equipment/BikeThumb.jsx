// A bike's photo (CIQ-65), or a plain line drawing of a bike when there isn't one.
// width × height in px; dark draws the placeholder for the navy header. A cut-out (background
// removed, CIQ-126) is shown whole on a light surface, so dark bikes stay visible on navy too.
export default function BikeThumb({ url, name, width, height, dark = false, cutout = false, rounded = 'rounded-lg' }) {
  const box = { width, height, flexShrink: 0 }
  if (url && cutout) {
    return <img src={url} alt={name} className={`${rounded} object-contain`} style={{ ...box, boxSizing: 'border-box', padding: typeof width === 'number' ? 2 : 8, backgroundColor: dark ? 'rgb(var(--rgb-white) / 0.92)' : 'var(--color-bg)' }} />
  }
  if (url) return <img src={url} alt={name} className={`${rounded} object-cover`} style={box} />
  const stroke = dark ? 'rgb(var(--rgb-white) / 0.35)' : 'var(--color-faint)'
  return (
    <span className={`${rounded} inline-flex items-center justify-center`} aria-hidden="true"
      style={{ ...box, backgroundColor: dark ? 'rgb(var(--rgb-white) / 0.08)' : 'rgb(var(--rgb-ink) / 0.04)' }}>
      <svg viewBox="0 0 60 36" style={{ width: '70%', height: '70%' }} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="13" cy="24" r="9" />
        <circle cx="47" cy="24" r="9" />
        <path d="M13 24 L27 25 L23 10 L13 24 M23 10 L41 9 L44 14 L27 25 M44 14 L47 24 M23 10 L21 6 M18 6 L25 6 M41 9 L45 6" />
      </svg>
    </span>
  )
}
