import { fmtDurShort, stepDur, fmtDurHMS, parseDurInput } from './workoutMath'

export default function DurInput({ val, onChange, minVal = 0.25, maxVal = 30 }) {
  const displayKey = fmtDurShort(val ?? minVal)
  const editDefault = fmtDurHMS(val ?? minVal)
  return (
    <div className="flex items-center gap-0.5">
      <button onClick={() => onChange(stepDur(val ?? minVal, -1, minVal, maxVal))}
        className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)', fontSize: 12 }}>−</button>
      <input
        key={displayKey}
        type="text"
        defaultValue={editDefault}
        className="data-value text-xs font-semibold text-center"
        style={{ width: '4.5rem', background: 'transparent', border: 'none', borderBottom: '1px solid rgb(var(--rgb-ink) / 0.15)', outline: 'none', color: 'var(--color-text)', padding: '0 2px' }}
        onFocus={e => e.target.select()}
        onBlur={e => {
          const parsed = parseDurInput(e.target.value, minVal, maxVal)
          if (parsed !== null) onChange(parsed)
          else e.target.value = editDefault
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
          if (e.key === 'Escape') { e.target.value = editDefault; e.target.blur() }
        }}
      />
      <button onClick={() => onChange(stepDur(val ?? minVal, 1, minVal, maxVal))}
        className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)', fontSize: 12 }}>+</button>
    </div>
  )
}
