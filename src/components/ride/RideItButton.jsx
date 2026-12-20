import { Play } from 'lucide-react'

// Ride it: opens the ride view for a planned workout (CIQ-199). compact = a small outlined
// button beside Do this on the Overview; else a full-width bar (the calendar's workout).
export default function RideItButton({ onClick, compact = false }) {
  if (compact) {
    return (
      <button onClick={onClick} className="ml-auto text-[13px] font-semibold px-3 py-1.5 rounded flex items-center gap-1.5"
        style={{ color: 'var(--color-blue-text)', border: '1px solid rgb(var(--rgb-blue) / 0.4)' }}>
        <Play size={14} strokeWidth={1.75} /> Ride it
      </button>
    )
  }
  return (
    <button onClick={onClick} className="btn-primary w-full flex items-center justify-center gap-2 py-2.5 text-[14px] font-semibold">
      <Play size={16} strokeWidth={1.75} /> Ride it now
    </button>
  )
}
