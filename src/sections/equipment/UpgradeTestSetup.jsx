import { useState } from 'react'
import { COURSE_KINDS, PACING, cleanCourse, protocolSteps } from './upgradeTest'

const muted = { color: 'var(--color-text-muted)' }
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }

// The test's course and pacing, with the protocol written out as it's chosen.
export default function UpgradeTestSetup({ course, busy, onSave, onCancel }) {
  const [form, setForm] = useState(() => cleanCourse(course))
  const set = patch => setForm(f => ({ ...f, ...patch }))
  const unit = form.pacing === 'hr' ? 'bpm' : 'W'

  return (
    <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); onSave(cleanCourse(form)) }}>
      <label className="block text-sm">
        <span className="section-title">Course</span>
        <input className="mt-1 w-full sm:w-80 rounded px-2.5 py-1.5 text-sm" style={inputStyle} maxLength={60}
          placeholder="e.g. River loop, Old Mill climb" value={form.name} onChange={e => set({ name: e.target.value })} />
      </label>
      <Choice legend="What kind" options={COURSE_KINDS} value={form.kind} onChange={kind => set({ kind })} />
      <Choice legend="How you'll ride it" options={PACING} value={form.pacing} onChange={pacing => set({ pacing, target: null })} />
      {form.pacing !== 'feel' && (
        <label className="block text-sm">
          <span className="section-title">Target</span>
          <span className="mt-1 flex items-center gap-2">
            <input type="number" inputMode="numeric" min="1" className="w-24 rounded px-2.5 py-1.5 text-sm data-value" style={inputStyle}
              value={form.target ?? ''} onChange={e => set({ target: e.target.value })} aria-label={`Target in ${unit}`} />
            <span className="text-xs" style={muted}>{unit}, steady and hard enough to repeat, not a race</span>
          </span>
        </label>
      )}
      <div>
        <p className="section-title">How to ride it</p>
        <ol className="mt-1 list-decimal pl-5 space-y-0.5 text-[13px]" style={muted}>
          {protocolSteps(cleanCourse(form)).map(s => <li key={s}>{s}</li>)}
        </ol>
      </div>
      <div className="flex gap-2">
        <button className="btn-primary text-xs" disabled={busy}>Save test</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function Choice({ legend, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="section-title">{legend}</legend>
      <div className="mt-1 grid sm:grid-cols-3 gap-2">
        {options.map(o => (
          <label key={o.value} className="flex items-start gap-2 rounded-lg px-3 py-2 cursor-pointer text-sm"
            style={{ border: value === o.value ? '1px solid var(--color-blue)' : 'var(--border)' }}>
            <input type="radio" className="mt-0.5" checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}<span className="block text-[11px]" style={muted}>{o.hint}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
