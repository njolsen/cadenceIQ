export default function KpiTile({ label, value, unit, change, positive }) {
  return (
    <div className="card p-4">
      <p className="section-title mb-2">{label}</p>
      <div className="flex items-end justify-between gap-1">
        <div className="min-w-0">
          <span className="text-2xl font-semibold data-value leading-none">{value ?? '—'}</span>
          {unit && <span className="text-xs ml-1" style={{ color: 'var(--color-text-muted)' }}>{unit}</span>}
        </div>
        {change != null && (
          <span className="text-xs font-medium data-value px-2 py-0.5 rounded mb-0.5 shrink-0"
            style={{
              backgroundColor: positive ? 'rgb(var(--rgb-good) / 0.12)' : 'rgb(var(--rgb-bad) / 0.10)',
              color:            positive ? 'var(--color-good-text)' : 'var(--color-bad-text)',
            }}>
            {positive && change > 0 ? '+' : ''}{change}
          </span>
        )}
      </div>
    </div>
  )
}
