// A block's % FTP (CIQ-244): typed in, or nudged by 5 with − and +, with the watts beside it.
const PCT = { MIN: 10, MAX: 250, STEP: 5 }
const fit = v => Math.min(PCT.MAX, Math.max(PCT.MIN, Math.round(v)))
const nudge = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', fontSize: 12 }

export default function PctField({ label, value, onChange, ftp }) {
  const commit = input => {
    const typed = parseFloat(input.value)
    const next = Number.isFinite(typed) && typed > 0 ? fit(typed) : value
    input.value = next
    if (next !== value) onChange(next)
  }
  return (
    <div className="flex items-center gap-1.5">
      <p className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{label}</p>
      <div className="flex items-center gap-0.5">
        <button type="button" aria-label={`Lower ${label}`} onClick={() => onChange(fit(value - PCT.STEP))}
          className="w-5 h-5 rounded-full flex items-center justify-center" style={{ ...nudge, color: 'var(--color-text-muted)' }}>−</button>
        <input key={value} type="text" inputMode="numeric" aria-label={label} defaultValue={value}
          className="data-value text-xs font-semibold text-right w-8 bg-transparent outline-none"
          style={{ borderBottom: '1px solid rgb(var(--rgb-ink) / 0.15)', color: 'var(--color-text)' }}
          onFocus={e => e.target.select()}
          onBlur={e => commit(e.target)}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
            if (e.key === 'Escape') { e.target.value = value; e.target.blur() }
          }} />
        <span className="data-value text-xs font-semibold">%</span>
        <button type="button" aria-label={`Raise ${label}`} onClick={() => onChange(fit(value + PCT.STEP))}
          className="w-5 h-5 rounded-full flex items-center justify-center" style={{ ...nudge, color: 'var(--color-text)' }}>+</button>
      </div>
      {ftp > 0 && <span className="data-value text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{Math.round(value / 100 * ftp)}w</span>}
    </div>
  )
}
