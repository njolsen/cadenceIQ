import { scoreColor } from '../athlete/overview/readiness'

// A 0–100 score in its band's colour, or a dash when there's none.
export default function JournalScore({ value, prefix = '' }) {
  if (value == null) return <span className="data-value" style={{ color: 'var(--color-faint)' }}>—</span>
  return <span className="data-value font-semibold" style={{ color: scoreColor(value).text }}>{prefix}{value}</span>
}
