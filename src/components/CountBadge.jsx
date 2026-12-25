import { waitingText } from '../sections/social/deals/questions'

// A small count beside a label, for things waiting on the rider (CIQ-295). Nothing at 0.
// Navy on white or white on navy, never a status colour or the pink highlight.
export default function CountBadge({ count, onDark = false }) {
  if (!count) return null
  return (
    <span className="data-value ml-1.5 inline-flex items-center justify-center rounded-full text-[11px] font-semibold leading-none min-w-[18px] h-[18px] px-1"
      style={{ backgroundColor: onDark ? 'var(--color-white)' : 'var(--color-navy)', color: onDark ? 'var(--color-navy)' : 'var(--color-white)' }}
      data-testid="count-badge">
      <span aria-hidden="true">{count > 9 ? '9+' : count}</span>
      <span className="sr-only">{waitingText(count)}</span>
    </span>
  )
}
