import { dim, shade } from './rideStyle'

// One number on the ride screen, readable from the saddle.
export default function Tile({ label, value, unit, big = false, accent, note = null }) {
  return (
    <div className="rounded-md px-3 py-2.5 flex flex-col" style={shade}>
      <span className="text-[12px]" style={dim}>{label}</span>
      <span className={`data-value font-semibold leading-none mt-1 ${big ? 'text-[56px] sm:text-[72px]' : 'text-[30px] sm:text-[36px]'}`}
        style={{ color: accent ?? 'var(--color-white)' }}>
        {value ?? '—'}{value != null && unit && <span className="text-[14px] font-normal ml-1" style={dim}>{unit}</span>}
      </span>
      {note && <span className="data-value text-[13px] mt-2" style={dim}>{note}</span>}
    </div>
  )
}
