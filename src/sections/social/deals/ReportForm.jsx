import { useState } from 'react'
import { REPORT_NOTE_MAX, REPORT_REASONS } from './deals'

// Report a deal (CIQ-277): a reason and an optional note, once per deal. The poster is never
// told who reported it; the owner sees the reasons and notes, not the names.
export default function ReportForm({ onSend, onCancel }) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function submit(e) {
    e.preventDefault()
    if (!reason) { setError('Pick a reason'); return }
    setBusy(true); setError(null)
    try { await onSend(reason, note) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="rounded-md p-3 space-y-2" style={{ border: 'var(--border)' }} data-testid="report-form">
      <fieldset>
        <legend className="text-xs font-semibold" style={{ color: 'var(--color-text)' }}>What’s wrong with it?</legend>
        <div className="mt-1.5 grid sm:grid-cols-2 gap-x-4 gap-y-1">
          {REPORT_REASONS.map(r => (
            <label key={r.key} className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-text)' }}>
              <input type="radio" name="report-reason" value={r.key} checked={reason === r.key} onChange={() => setReason(r.key)} /> {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Anything to add (optional)
        <textarea className="mt-1 w-full rounded px-2 py-1 text-sm" rows={2} maxLength={REPORT_NOTE_MAX} value={note}
          onChange={e => setNote(e.target.value)} style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }} />
      </label>
      <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
        Only CadenceIQ sees reports. Whoever posted it isn’t told who reported it.
      </p>
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary text-xs" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}
