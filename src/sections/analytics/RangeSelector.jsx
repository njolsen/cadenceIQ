import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { RANGES } from './analyticsCharts'
import { SHOW_PRICING } from '../../lib/tiers'

// 4W / 12W / 6M / 1Y. maxDays: the longest range the rider's plan shows (Free: 90, CIQ-158), or
// null for every range; longer ones are drawn locked, with a link to compare plans.
export default function RangeSelector({ range, onRange, maxDays = null }) {
  const locked = r => maxDays != null && r.days > maxDays
  const anyLocked = RANGES.some(locked)
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded overflow-hidden" style={{ border: 'var(--border)' }}>
        {RANGES.map((r, i) => (
          <button key={r.label}
            onClick={() => onRange(r)}
            disabled={locked(r)}
            aria-pressed={range.label === r.label}
            title={locked(r) ? `The last ${r.long} is part of Base` : undefined}
            className="px-3 py-1 text-[13px] font-medium data-value transition-colors inline-flex items-center gap-1 disabled:cursor-not-allowed"
            style={{
              backgroundColor: range.label === r.label ? 'var(--color-navy)' : 'var(--color-surface)',
              color:            range.label === r.label ? 'var(--color-white)' : locked(r) ? 'var(--color-faint)' : 'var(--color-text-muted)',
              borderLeft:       i ? 'var(--border)' : 'none',
            }}>
            {locked(r) && <Lock size={11} strokeWidth={1.75} aria-hidden="true" />}{r.label}
          </button>
        ))}
      </div>
      {SHOW_PRICING && anyLocked && <Link to="/account#plans" className="text-[12px] font-semibold whitespace-nowrap" style={{ color: 'var(--color-blue-text)' }}>Compare plans</Link>}
    </div>
  )
}
