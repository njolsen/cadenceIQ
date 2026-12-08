export default function ModifierRow({ label, options, value, onChange, disabled = false }) {
  function optStyle(opt) {
    const active = value === opt.value
    if (!active) return { backgroundColor: 'transparent', color: 'var(--color-text-muted)', border: '0.5px solid transparent' }
    if (opt.value === 'none') return { backgroundColor: 'rgb(var(--rgb-good) / 0.10)', color: 'var(--color-good-text)', border: '0.5px solid rgb(var(--rgb-good) / 0.25)' }
    if (opt.value === 'mild' || opt.value === 'light' || opt.value === 'minor')
      return { backgroundColor: 'rgb(var(--rgb-medium) / 0.12)', color: 'var(--color-medium-text)', border: '0.5px solid rgb(var(--rgb-medium) / 0.30)' }
    return { backgroundColor: 'rgb(var(--rgb-bad) / 0.12)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.25)' }
  }
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] w-14 shrink-0" style={{ color: 'var(--color-text-muted)' }}>{label}</span>
      <div className="flex items-center gap-1">
        {options.map(opt => (
          <button key={opt.value} onClick={() => onChange(opt.value)} disabled={disabled}
            className="text-[11px] px-2 py-0.5 rounded-full transition-colors disabled:cursor-default"
            style={{ fontWeight: value === opt.value ? 600 : 400, ...optStyle(opt) }}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}
