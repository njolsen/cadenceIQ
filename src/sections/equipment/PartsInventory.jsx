import { useState } from 'react'
import { money, PART_STATUSES } from './partsData'
import PartForm from './PartForm'

const FILTERS = [['all', 'All'], ['owned', 'Owned'], ['wishlist', 'Wishlist']]
const pill = active => ({
  backgroundColor: active ? 'var(--color-navy)' : 'rgb(var(--rgb-ink) / 0.06)',
  color: active ? 'var(--color-white)' : 'var(--color-text-muted)',
})

// The parts inventory (CIQ-54): parts owned or wished for, with type, brand, price, status
// and the build each is planned for. builds names the builds; handlers resolve true / false.
export default function PartsInventory({ parts, builds, onAdd, onUpdate, onRemove }) {
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null) // part id | 'new' | null
  const [confirmRemove, setConfirmRemove] = useState(null)
  const buildName = Object.fromEntries(builds.map(b => [b.id, b.name]))
  const shown = parts.filter(p => filter === 'all' || p.status === filter)
  const total = status => parts.filter(p => p.status === status).reduce((s, p) => s + (p.price ?? 0), 0)

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center gap-2" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.07)' }}>
        <p className="section-title mr-auto">Parts</p>
        {FILTERS.map(([k, label]) => (
          <button key={k} onClick={() => setFilter(k)} className="text-[11px] font-medium px-2.5 py-0.5 rounded-full" style={pill(filter === k)}>{label}</button>
        ))}
        <button onClick={() => setEditing('new')} className="text-[11px] font-semibold ml-1" style={{ color: 'var(--color-blue-text)' }}>+ Add part</button>
      </div>
      {parts.length > 0 && (
        <p className="px-5 pt-2.5 text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
          Owned <span className="data-value" style={{ color: 'var(--color-text)' }}>{money(total('owned'))}</span>
          {' · '}Wishlist <span className="data-value" style={{ color: 'var(--color-text)' }}>{money(total('wishlist'))}</span>
        </p>
      )}

      {editing === 'new' && <PartForm onSave={onAdd} onCancel={() => setEditing(null)} />}

      {parts.length === 0 && editing !== 'new' && (
        <p className="px-5 py-4 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          No parts yet. Add parts you own (a spare wheelset, a groupset in a box) or want, then plan them into a build.
        </p>
      )}

      <ul className="py-1.5">
        {shown.map(p => (
          <li key={p.id} style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.05)' }}>
            {editing === p.id ? (
              <PartForm part={p} onSave={patch => onUpdate(p.id, patch)} onCancel={() => setEditing(null)} />
            ) : (
              <div className="px-5 py-2 flex items-center gap-3 text-xs">
                <span className="text-[10px] px-2 py-0.5 rounded-full shrink-0 w-20 sm:w-24 text-center truncate"
                  style={{ backgroundColor: 'rgb(var(--rgb-icon) / 0.08)', color: 'var(--color-icon)' }}>{p.type}</span>
                <button onClick={() => setEditing(p.id)} className="min-w-0 flex-1 text-left">
                  <span className="font-medium block truncate" style={{ color: 'var(--color-text)' }}>{p.name}</span>
                  <span className="block truncate text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                    {[p.brand, p.condition, p.buildId && buildName[p.buildId] && `for ${buildName[p.buildId]} · ${p.buildSlot}`].filter(Boolean).join(' · ') || '—'}
                  </span>
                </button>
                <span className="text-[10px] px-2 py-0.5 rounded-full shrink-0 hidden sm:inline"
                  style={p.status === 'owned'
                    ? { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)' }
                    : { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>{PART_STATUSES[p.status]}</span>
                <span className="data-value w-16 text-right shrink-0" style={{ color: 'var(--color-text)' }}>{money(p.price)}</span>
                {confirmRemove === p.id ? (
                  <span className="flex gap-1 shrink-0">
                    <button onClick={async () => { if (await onRemove(p.id)) setConfirmRemove(null) }} className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                      style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Remove</button>
                    <button onClick={() => setConfirmRemove(null)} className="text-[11px] px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>Keep</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmRemove(p.id)} aria-label={`Remove ${p.name}`} className="text-sm shrink-0 opacity-40 hover:opacity-100"
                    style={{ color: 'var(--color-text-muted)' }}>×</button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
