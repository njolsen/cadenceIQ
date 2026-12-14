import { RANGES } from './analyticsCharts'

// 4W / 12W / 6M / 1Y.
export default function RangeSelector({ range, onRange }) {
  return (
    <div className="flex items-center rounded overflow-hidden" style={{ border: 'var(--border)' }}>
      {RANGES.map((r, i) => (
        <button key={r.label}
          onClick={() => onRange(r)}
          aria-pressed={range.label === r.label}
          className="px-3 py-1 text-[13px] font-medium data-value transition-colors"
          style={{
            backgroundColor: range.label === r.label ? 'var(--color-navy)' : 'var(--color-surface)',
            color:            range.label === r.label ? 'var(--color-white)' : 'var(--color-text-muted)',
            borderLeft:       i ? 'var(--border)' : 'none',
          }}>
          {r.label}
        </button>
      ))}
    </div>
  )
}
