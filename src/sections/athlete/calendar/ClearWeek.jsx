import { useState } from 'react'

const muted = { color: 'var(--color-text-muted)' }
const shortDay = iso => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

// The confirm for Clear week (CIQ-223): lists what goes. onClear(ids) → true when removed.
export default function ClearWeek({ monday, items, onClear, onClose }) {
  const [busy, setBusy] = useState(false)
  const count = `${items.length} item${items.length === 1 ? '' : 's'}`

  async function clear() {
    setBusy(true)
    const ok = await onClear(items.map(i => i.id))
    if (ok) onClose()
    else setBusy(false)
  }

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4" style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.45)' }} onClick={busy ? undefined : onClose}>
      <div role="dialog" aria-modal="true" aria-label="Clear week" className="card w-full max-w-sm p-5 max-h-full overflow-y-auto" onClick={e => e.stopPropagation()}>
        <p className="section-title">Clear the week of {shortDay(monday)}</p>
        <p className="text-xs mt-1" style={muted}>
          {items.length ? `This deletes ${count} of planned training. Rides, races, life events and anything already done stay.` : 'There is no planned training to clear in this week.'}
        </p>
        {items.length > 0 && (
          <ul className="mt-3 space-y-1">
            {items.map(i => (
              <li key={i.id} className="flex justify-between gap-3 text-xs">
                <span className="truncate" style={{ color: 'var(--color-text)' }}>{i.label}</span>
                <span className="data-value shrink-0" style={muted}>{shortDay(i.date)}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end items-center gap-3 mt-4">
          <button className="btn-ghost text-xs" onClick={onClose} disabled={busy}>{items.length ? 'Cancel' : 'Close'}</button>
          {items.length > 0 && (
            <button onClick={clear} disabled={busy} className="text-xs font-semibold px-3 py-2 rounded disabled:opacity-50"
              style={{ color: 'var(--color-bad-text)', border: '1px solid rgb(var(--rgb-bad) / 0.4)' }}>{busy ? 'Clearing…' : `Clear ${count}`}</button>
          )}
        </div>
      </div>
    </div>
  )
}
