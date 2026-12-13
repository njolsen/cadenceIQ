import { useState } from 'react'
import { cleanResult, formatRaceTime, parseRaceTime } from '../../lib/raceResults'

const input = 'w-full rounded px-2 py-1 text-sm data-value'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }
const label = 'block text-[11px]'
const labelStyle = { color: 'var(--color-text-muted)' }

// Place, field size, finish time and a note for one race. onSave(result | null) (null clears it).
export default function RaceResultForm({ result, onSave, onCancel }) {
  const [form, setForm] = useState({
    place: result?.place ?? '', field: result?.field ?? '',
    time: result?.timeS != null ? formatRaceTime(result.timeS) : '', note: result?.note ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = key => e => setForm(f => ({ ...f, [key]: e.target.value }))

  async function save(value) {
    setBusy(true)
    setError(null)
    try { await onSave(value) } catch (err) { setError(err.message); setBusy(false) }
  }

  function submit(e) {
    e.preventDefault()
    const timeS = parseRaceTime(form.time)
    if (form.time.trim() && timeS == null) { setError('Write the time as h:mm:ss or mm:ss.'); return }
    const place = form.place === '' ? null : Number(form.place)
    const field = form.field === '' ? null : Number(form.field)
    if (place != null && field != null && place > field) { setError('The place can’t be more than the field.'); return }
    save(cleanResult({ place, field, timeS, note: form.note }))
  }

  return (
    <form onSubmit={submit} className="mt-2 space-y-2 rounded p-3" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.04)', border: 'var(--border)' }}>
      <div className="grid grid-cols-3 gap-2">
        <label className={label} style={labelStyle}>
          Place
          <input className={input} style={inputStyle} type="number" min="1" inputMode="numeric" value={form.place} onChange={set('place')} autoFocus />
        </label>
        <label className={label} style={labelStyle}>
          Field size
          <input className={input} style={inputStyle} type="number" min="1" inputMode="numeric" value={form.field} onChange={set('field')} />
        </label>
        <label className={label} style={labelStyle}>
          Time
          <input className={input} style={inputStyle} value={form.time} onChange={set('time')} placeholder="1:52:07" />
        </label>
      </div>
      <label className={label} style={labelStyle}>
        Note
        <input className={`${input} font-normal`} style={inputStyle} maxLength={300} value={form.note} onChange={set('note')}
          placeholder="Bridged with 2 laps to go, 4th in the sprint" />
      </label>
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary text-xs" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel}>Cancel</button>
        {result && (
          <button type="button" className="text-xs underline ml-auto" style={{ color: 'var(--color-bad-text)' }} disabled={busy}
            onClick={() => save(null)}>Clear result</button>
        )}
      </div>
    </form>
  )
}
