import { Check } from 'lucide-react'

// The Done tick on a gym or PT / mobility session (CIQ-214). A span with checkbox semantics,
// since it sits inside the calendar's day button; it stops the click so the day doesn't open.
// size: the box in px; label: the session's name for screen readers.
export default function DoneTick({ done, onToggle, label, size = 14 }) {
  const toggle = e => { e.stopPropagation(); e.preventDefault(); onToggle() }
  return (
    <span role="checkbox" aria-checked={Boolean(done)} aria-label={`${label}: done`} tabIndex={0}
      title={done ? 'Done: tap to undo' : 'Mark as done'}
      onClick={toggle}
      onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') toggle(e) }}
      className="shrink-0 inline-flex items-center justify-center rounded cursor-pointer"
      style={{
        width: size, height: size,
        border: done ? 'none' : '1.5px solid var(--color-faint)',
        backgroundColor: done ? 'var(--color-good)' : 'var(--color-white)',
        color: 'var(--color-white)',
      }}>
      {done && <Check size={size - 4} strokeWidth={3} aria-hidden="true" />}
    </span>
  )
}
