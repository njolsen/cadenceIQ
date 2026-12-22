import { Star } from 'lucide-react'

// The rider marks a ride as a key session of the week (CIQ-246), or takes the star off.
export default function KeyToggle({ on, onToggle }) {
  return (
    <button type="button" onClick={onToggle} aria-pressed={Boolean(on)}
      className="self-start inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
      style={{ border: 'var(--border)', backgroundColor: on ? 'rgb(var(--rgb-blue) / 0.1)' : 'var(--color-white)', color: on ? 'var(--color-blue-text)' : 'var(--color-text-muted)' }}>
      <Star size={13} fill={on ? 'currentColor' : 'none'} />
      Key session
    </button>
  )
}
