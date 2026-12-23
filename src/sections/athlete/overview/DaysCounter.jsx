import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { MAX_DAYS } from './timeOff'

// The days-off counter (CIQ-266): − / + step at once, a typed number is kept on Enter or when
// leaving the box. tone: 'dark' on the navy Today section, 'light' on a card.
export default function DaysCounter({ value, onChange, min = 1, max = MAX_DAYS, disabled, tone = 'light', label = 'Days off' }) {
  const [typed, setTyped] = useState(null)
  const dark = tone === 'dark'
  const line = dark ? '1px solid rgb(var(--rgb-white) / 0.2)' : 'var(--border)'
  const ink = dark ? 'var(--color-white)' : 'var(--color-text)'
  const set = n => { setTyped(null); const v = Math.min(max, Math.max(min, Math.round(Number(n)))); if (Number.isFinite(v) && v !== value) onChange(v) }
  const step = 'w-8 h-8 flex items-center justify-center disabled:opacity-40'
  return (
    <div className="inline-flex items-center rounded overflow-hidden" style={{ border: line }} role="group" aria-label={label}>
      <button type="button" className={step} disabled={disabled || value <= min} onClick={() => set(value - 1)} aria-label="One day fewer" style={{ color: ink }}>
        <Minus size={14} strokeWidth={2} />
      </button>
      <input type="number" inputMode="numeric" min={min} max={max} aria-label={label} disabled={disabled}
        value={typed ?? value} onChange={e => setTyped(e.target.value)}
        onBlur={() => typed != null && set(typed)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
        className="w-12 h-8 text-center data-value text-[14px] font-semibold bg-transparent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        style={{ color: ink, borderLeft: line, borderRight: line }} />
      <button type="button" className={step} disabled={disabled || value >= max} onClick={() => set(value + 1)} aria-label="One day more" style={{ color: ink }}>
        <Plus size={14} strokeWidth={2} />
      </button>
    </div>
  )
}
