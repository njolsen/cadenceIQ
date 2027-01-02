import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { useProfile } from '../../context/ProfileContext'
import StartPicker from './StartPicker'
import Field from './Field'
import { FIELD_INPUT as input, FIELD_INPUT_STYLE as inputStyle } from './fieldStyles'
import FormButtons from './FormButtons'
import { CATEGORIES, EVENT_KINDS, emptyEventForm, eventRow, eventToForm, LIMITS, speedUnit } from './events'

// Add or edit an event. onSave(row) resolves when saved; throws to show an error.
export default function EventForm({ event, onSave, onCancel }) {
  const { units } = useProfile().profile
  const [form, setForm] = useState(() => (event ? eventToForm(event, units) : emptyEventForm(todayIso())))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  // An event posted before start points can be edited without gaining one.
  const needStart = !event || Boolean(event.start)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    const { row, error: problem } = eventRow(form, units, new Date(), { needStart })
    if (problem) { setError(problem); return }
    setBusy(true)
    setError(null)
    try { await onSave(row) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="px-5 py-4 space-y-3" style={{ borderTop: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>
        {needStart ? 'A post needs a title and where it starts.' : 'A post needs a title.'} A race also needs a BikeReg link.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Title" need="required" className="sm:col-span-2">
          <input className={input} style={inputStyle} value={form.title} maxLength={LIMITS.title} onChange={set('title')}
            placeholder="Saturday hills, no-drop" autoFocus />
        </Field>
        <Field label="Tag">
          <select className={input} style={inputStyle} value={form.kind} onChange={set('kind')}>
            {EVENT_KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <input type="date" className={input} style={inputStyle} value={form.date} onChange={set('date')} />
          </Field>
          <Field label="Start">
            <input type="time" className={input} style={inputStyle} value={form.time} onChange={set('time')} />
          </Field>
        </div>
        <Field label="Intensity" need="optional">
          <select className={input} style={inputStyle} value={form.category} onChange={set('category')}>
            <option value="">Not set</option>
            {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={form.category === 'A' ? `Speed, at least (${speedUnit(units)})` : `Speed from (${speedUnit(units)})`}>
            <input className={input} style={inputStyle} value={form.speedLow} onChange={set('speedLow')} inputMode="decimal" />
          </Field>
          {form.category !== 'A' && (
            <Field label={`to (${speedUnit(units)})`}>
              <input className={input} style={inputStyle} value={form.speedHigh} onChange={set('speedHigh')} inputMode="decimal" />
            </Field>
          )}
        </div>
        <Field label="Where" need="optional" className="sm:col-span-2">
          <input className={input} style={inputStyle} value={form.location} maxLength={LIMITS.location} onChange={set('location')}
            placeholder="Coffee shop on Main St" />
        </Field>
        <Field label="Description" need="optional" className="sm:col-span-2">
          <textarea className={input} style={inputStyle} rows={3} value={form.details} maxLength={LIMITS.details} onChange={set('details')}
            placeholder="Route, pace, regroup points" />
        </Field>
        <Field label={form.kind === 'race' ? 'BikeReg link' : 'Link'} need={form.kind === 'race' ? 'required' : 'optional'} className="sm:col-span-2">
          <input className={input} style={inputStyle} value={form.url} maxLength={LIMITS.url} onChange={set('url')}
            placeholder={form.kind === 'race' ? 'https://www.bikereg.com/…' : 'https://…'} inputMode="url" />
        </Field>
      </div>
      <StartPicker value={form.start} routeId={event?.routeId} optional={!needStart}
        onChange={start => setForm(f => ({ ...f, start }))} />
      {error && <p className="text-[13px]" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <FormButtons busy={busy} label={event ? 'Save event' : 'Post event'} onCancel={onCancel} />
    </form>
  )
}
