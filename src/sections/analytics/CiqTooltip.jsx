// The tooltip on every Analytics chart.
export default function CiqTooltip({ active, payload, label, suffixes = {} }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{
      backgroundColor: 'var(--color-white)',
      border: '0.5px solid rgb(var(--rgb-ink) / 0.12)',
      borderRadius: 12,
      padding: '10px 14px',
      boxShadow: '0 4px 16px rgb(var(--rgb-ink) / 0.10)',
      fontSize: 12,
      minWidth: 120,
    }}>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: 6, fontFamily: 'DM Sans, system-ui' }}>{label}</p>
      {payload.map((p, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 2 }}>
          <span style={{ color: p.color, display: 'flex', alignItems: 'center', gap: 5, fontFamily: 'DM Sans, system-ui' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: p.color, display: 'inline-block', flexShrink: 0 }} />
            {p.name}
          </span>
          <span style={{ fontFamily: 'DM Mono, monospace', color: 'var(--color-text)', fontWeight: 500 }}>
            {p.value}{suffixes[p.dataKey] || ''}
          </span>
        </div>
      ))}
    </div>
  )
}
