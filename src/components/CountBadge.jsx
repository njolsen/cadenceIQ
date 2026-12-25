// A small pink count beside a nav item or tab (CIQ-295). Hidden from screen readers: the item's
// own label says what the number means.
export default function CountBadge({ count, testId }) {
  if (!count) return null
  return (
    <span aria-hidden="true" data-testid={testId}
      className="ml-1.5 inline-flex items-center justify-center rounded-full text-[11px] font-semibold tabular-nums leading-none min-w-[18px] h-[18px] px-1"
      style={{ backgroundColor: 'var(--color-pink)', color: 'var(--color-white)' }}>
      {count > 9 ? '9+' : count}
    </span>
  )
}
