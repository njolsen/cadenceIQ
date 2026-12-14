import { PLAN_DAYS } from '../../../../lib/planFormat'

const muted = { color: 'var(--color-text-muted)' }
const input = 'min-h-[44px] rounded-lg px-2.5 text-[14px] w-full'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }

function Chip({ on, onClick, children }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="min-h-[40px] px-3 rounded text-[13px] font-semibold"
      style={on ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', border: '1px solid var(--color-navy)' }
        : { color: 'var(--color-text)', border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}>
      {children}
    </button>
  )
}

// One question of Build my plan (CIQ-92). field: from INTAKE_SECTIONS; value: the answer as
// typed; hint: a line from the rider's own rides, shown only here; weightUnit: 'lb' | 'kg'.
export default function IntakeField({ field, value, onChange, hint, weightUnit }) {
  const id = `intake-${field.key}`
  const label = field.unit === 'weight' ? `${field.label} (${weightUnit})` : field.label
  let control
  if (field.type === 'textarea') {
    control = <textarea id={id} value={value ?? ''} onChange={e => onChange(e.target.value)} rows={3} maxLength={1000}
      placeholder={field.placeholder} className="rounded-lg p-2.5 text-[14px] w-full" style={inputStyle} />
  } else if (field.type === 'days') {
    const days = value ?? []
    control = (
      <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${id}-label`}>
        {PLAN_DAYS.map(d => (
          <Chip key={d} on={days.includes(d)} onClick={() => onChange(days.includes(d) ? days.filter(x => x !== d) : [...days, d])}>{d}</Chip>
        ))}
      </div>
    )
  } else if (field.type === 'check') {
    return (
      <label htmlFor={id} className="flex items-center gap-2 min-h-[44px] text-[13px] font-semibold cursor-pointer" style={{ color: 'var(--color-icon)' }}>
        <input id={id} type="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)} className="w-4 h-4" />
        {label}
      </label>
    )
  } else if (field.type === 'choice' && field.options.length <= 4) {
    control = (
      <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby={`${id}-label`}>
        {field.options.map(o => <Chip key={o} on={value === o} onClick={() => onChange(value === o ? '' : o)}>{o}</Chip>)}
      </div>
    )
  } else if (field.type === 'choice') {
    control = (
      <select id={id} value={value ?? ''} onChange={e => onChange(e.target.value)} className={input} style={inputStyle}>
        <option value="">Choose…</option>
        {field.options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    )
  } else {
    control = <input id={id} type={field.type} value={value ?? ''} onChange={e => onChange(e.target.value)}
      min={field.min} max={field.max} step={field.step} placeholder={field.placeholder} maxLength={field.type === 'text' ? 1000 : undefined}
      inputMode={field.type === 'number' ? 'decimal' : undefined}
      className={`${input} ${field.type === 'number' ? 'data-value max-w-[160px]' : ''}`} style={inputStyle} />
  }
  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <label id={`${id}-label`} htmlFor={id} className="text-[13px] font-semibold" style={{ color: 'var(--color-icon)' }}>
        {label}{field.required && <span style={muted}> · needed</span>}
      </label>
      {control}
      {field.help && <span className="text-[12px]" style={muted}>{field.help}</span>}
      {hint && <span className="text-[12px]" style={{ color: 'var(--color-blue-text)' }}>{hint}</span>}
    </div>
  )
}
