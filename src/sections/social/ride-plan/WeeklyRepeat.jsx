import { useState } from 'react'

// Post the same ride, route and segments on the weeks after this one.
export default function WeeklyRepeat({ busy, onRepeat }) {
  const [weeks, setWeeks] = useState(4)
  const [done, setDone] = useState(null)
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <label className="inline-flex items-center gap-1.5">
        Repeat weekly for
        <select className="rounded px-1.5 py-1" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
          value={weeks} onChange={e => setWeeks(Number(e.target.value))}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} more week{n > 1 ? 's' : ''}</option>)}
        </select>
      </label>
      <button className="btn-ghost text-xs" disabled={busy || done !== null} onClick={async () => { if (await onRepeat(weeks)) setDone(weeks) }}>Post them</button>
      {done !== null && <span role="status">Posted {done} more ride{done > 1 ? 's' : ''}.</span>}
    </div>
  )
}
