import { useEffect, useState } from 'react'
import { TIERS, VIEW_AS_CHANGED } from '../../lib/tiers'
import { getViewAs, setViewAs } from '../../services/tierApi'

// The owner's View as (CIQ-159): see the app as Free, Base or Peak, in this tab only, to check
// what each tier gets. Testers' own plans don't change, and gates on the server read real grants.
export default function ViewAsPicker() {
  const [viewAs, setLocal] = useState(getViewAs)
  useEffect(() => {
    const changed = () => setLocal(getViewAs())
    window.addEventListener(VIEW_AS_CHANGED, changed)
    return () => window.removeEventListener(VIEW_AS_CHANGED, changed)
  }, [])

  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="view-as" className="text-[12px] font-semibold">View the app as</label>
        <select id="view-as" value={viewAs ?? ''} onChange={e => setViewAs(e.target.value || null)}
          className="text-[11px] px-1.5 py-0.5 rounded" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }}>
          <option value="">My own plan</option>
          {TIERS.map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
      </div>
      <p className="text-[10px] leading-snug mt-1" style={{ color: 'var(--color-text-muted)' }}>
        For checking what each tier sees. This tab only; nobody else&apos;s plan changes.
      </p>
    </div>
  )
}
