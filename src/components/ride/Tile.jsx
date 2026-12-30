import { dim, shade } from './rideStyle'

// One number on the ride screen, readable from the saddle: it fills its box. The figures are sized
// from the box itself (container units), by how many there are, so '278' and '1:02:30' both fit.
export default function Tile({ label, value, unit, big = false, accent, note = null }) {
  const text = String(value ?? '—')
  // A tabular figure is about half as wide as it is tall.
  const wide = Math.round(170 / Math.max(text.length, 2.4))
  return (
    <div className="rounded-2xl px-3 py-2.5 flex flex-col text-center" style={{ ...shade, boxShadow: 'inset 0 0 0 1px rgb(var(--rgb-white) / 0.07), inset 0 1px 0 rgb(var(--rgb-white) / 0.1)' }}>
      <span className="text-[14px] text-left" style={dim}>{label}</span>
      <span className={`relative grow shrink-0 ${big ? 'basis-[104px] sm:basis-[140px]' : 'basis-[64px] sm:basis-[76px]'}`} style={{ containerType: 'size' }}>
        <span className="absolute inset-0 flex items-center justify-center data-value font-semibold leading-none whitespace-nowrap"
          style={{ color: accent ?? 'var(--color-white)', fontSize: `min(${wide}cqw, 96cqh)` }}>
          {text}
        </span>
      </span>
      {value != null && unit && <span className="text-[15px] leading-none" style={dim}>{unit}</span>}
      {note && <span className="data-value text-[15px] mt-2" style={dim}>{note}</span>}
    </div>
  )
}
