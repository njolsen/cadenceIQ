export default function ModifierRow({ label, options, value, onChange }) {
  function optStyle(opt) {
    const active = value === opt.value
    if (!active) return { backgroundColor: 'transparent', color: 'var(--color-text-muted)', border: '0.5px solid transparent' }
    if (opt.value === 'none') return { backgroundColor: 'rgba(0,200,150,0.10)', color: '#00A87E', border: '0.5px solid rgba(0,200,150,0.25)' }
    if (opt.value === 'mild' || opt.value === 'light' || opt.value === 'minor')
      return { backgroundColor: 'rgba(245,166,35,0.12)', color: '#B87000', border: '0.5px solid rgba(245,166,35,0.30)' }
    return { backgroundColor: 'rgba(232,85,85,0.12)', color: '#C94444', border: '0.5px solid rgba(232,85,85,0.25)' }
  }
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] w-14 shrink-0" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <div className="flex items-center gap-1">
        {options.map(opt => (
          <button key={opt.value} onClick={() => onChange(opt.value)}
            className="text-[11px] px-2 py-0.5 rounded-full transition-colors"
            style={{ fontWeight: value === opt.value ? 600 : 400, ...optStyle(opt) }}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}
