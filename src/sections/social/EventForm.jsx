import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { EVENT_KINDS, emptyEventForm, eventRow, eventToForm, LIMITS } from './groups'

const input = 'w-full rounded px-2.5 py-1.5 text-sm'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }
const label = 'block text-xs'
const labelStyle = { color: 'var(--color-text-muted)' }

// Add or edit a group event. onSave(row) resolves when saved; throws to show an error.
export default function EventForm({ event, onSave, onCancel }) {
  const [form, setForm] = useState(() => (event ? eventToForm(event) : emptyEventForm(todayIso())))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    const { row, error: problem } = eventRow(form)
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
          Kind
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
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Where (optional)
          <input className={input} style={inputStyle} value={form.location} maxLength={LIMITS.location} onChange={set('location')}
            placeholder="Coffee shop on Main St" />
        </label>
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Details (optional)
          <textarea className={input} style={inputStyle} rows={2} value={form.details} maxLength={LIMITS.details} onChange={set('details')}
            placeholder="Route, pace, regroup points" />
        </label>
        <label className={`${label} sm:col-span-2`} style={labelStyle}>
          Link (optional)
          <input className={input} style={inputStyle} value={form.url} maxLength={LIMITS.url} onChange={set('url')}
            placeholder="https://… route or registration" inputMode="url" />
        </label>
      </div>
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary text-xs" disabled={busy}>{busy ? 'Saving…' : event ? 'Save event' : 'Post event'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
