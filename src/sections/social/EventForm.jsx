import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { useProfile } from '../../context/ProfileContext'
import StartPicker from './StartPicker'
import { CATEGORIES, EVENT_KINDS, emptyEventForm, eventRow, eventToForm, LIMITS, speedUnit } from './events'

const input = 'w-full rounded px-2.5 py-1.5 text-sm'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }
const label = 'block text-xs'
const labelStyle = { color: 'var(--color-text-muted)' }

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
    <form onSubmit={submit} className="px-5 py-4 space-y-2.5" style={{ borderTop: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Title
          <input className={input} style={inputStyle} value={form.title} maxLength={LIMITS.title} onChange={set('title')}
            placeholder="Saturday hills, no-drop" autoFocus />
        </label>
        <label className={label} style={labelStyle}>
          Tag
          <select className={input} style={inputStyle} value={form.kind} onChange={set('kind')}>
            {EVENT_KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={label} style={labelStyle}>
            Date
            <input type="date" className={input} style={inputStyle} value={form.date} onChange={set('date')} />
          </label>
          <label className={label} style={labelStyle}>
            Start
            <input type="time" className={input} style={inputStyle} value={form.time} onChange={set('time')} />
          </label>
        </div>
        <label className={label} style={labelStyle}>
          Intensity (optional)
          <select className={input} style={inputStyle} value={form.category} onChange={set('category')}>
            <option value="">Not set</option>
            {CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={label} style={labelStyle}>
            {form.category === 'A' ? `Speed, at least (${speedUnit(units)})` : `Speed from (${speedUnit(units)})`}
            <input className={input} style={inputStyle} value={form.speedLow} onChange={set('speedLow')} inputMode="decimal" />
          </label>
          {form.category !== 'A' && (
            <label className={label} style={labelStyle}>
              to ({speedUnit(units)})
              <input className={input} style={inputStyle} value={form.speedHigh} onChange={set('speedHigh')} inputMode="decimal" />
            </label>
          )}
        </div>
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Where (optional)
          <input className={input} style={inputStyle} value={form.location} maxLength={LIMITS.location} onChange={set('location')}
            placeholder="Coffee shop on Main St" />
        </label>
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Description (optional)
          <textarea className={input} style={inputStyle} rows={3} value={form.details} maxLength={LIMITS.details} onChange={set('details')}
            placeholder="Route, pace, regroup points" />
        </label>
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          {form.kind === 'race' ? 'BikeReg link' : 'Link (optional)'}
          <input className={input} style={inputStyle} value={form.url} maxLength={LIMITS.url} onChange={set('url')}
            placeholder={form.kind === 'race' ? 'https://www.bikereg.com/…' : 'https://…'} inputMode="url" />
        </label>
      </div>
      <StartPicker value={form.start} routeId={event?.routeId} optional={!needStart}
        onChange={start => setForm(f => ({ ...f, start }))} />
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary text-xs" disabled={busy}>{busy ? 'Saving…' : event ? 'Save event' : 'Post event'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
