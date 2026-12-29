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
      <div className="relative grid rounded-full overflow-hidden" style={{ border: 'var(--border)', gridTemplateColumns: `repeat(${RANGES.length}, minmax(0, 1fr))` }}>
        {/* The selected range's navy block slides to the one picked (CIQ-303). */}
        <span aria-hidden="true" className="absolute inset-y-0 left-0 pointer-events-none"
          style={{ width: `${100 / RANGES.length}%`, backgroundColor: 'var(--color-navy)', transform: `translateX(${Math.max(0, RANGES.findIndex(r => r.label === range.label)) * 100}%)`, transition: 'transform var(--motion-fast) var(--ease-out)' }} />
        {RANGES.map((r, i) => (
          <button key={r.label}
            onClick={() => onRange(r)}
            disabled={locked(r)}
            aria-pressed={range.label === r.label}
            title={locked(r) ? `The last ${r.long} is part of Base` : undefined}
            className="relative px-3 py-1 text-[13px] font-medium data-value transition-colors inline-flex items-center justify-center gap-1 disabled:cursor-not-allowed"
            style={{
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
