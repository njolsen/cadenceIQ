import { useState } from 'react'
import { Bike } from 'lucide-react'
import { fromDealText, money } from './partsData'
import PartForm from './PartForm'
import SafeLink from '../../components/SafeLink'

// The bike wishlist (CIQ-276): bikes a rider wants, kept apart from the bikes they own. Each is a
// parts row of type Bike, so it never counts in the garage's bikes, wear, rides or reminders.
// bikes = those rows; handlers resolve true / false like the parts inventory's.
export default function WishlistBikes({ bikes, onAdd, onUpdate, onRemove }) {
  const [editing, setEditing] = useState(null) // bike id | 'new' | null
  const [confirmRemove, setConfirmRemove] = useState(null)
  const total = bikes.reduce((s, b) => s + (b.price ?? 0), 0)

  return (
    <div className="card overflow-hidden" data-testid="bike-wishlist">
      <div className="px-5 py-3.5 flex flex-wrap items-center gap-2" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.07)' }}>
        <Bike size={14} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-icon)' }} />
        <p className="section-title mr-auto">Bike wishlist</p>
        {bikes.length > 0 && (
          <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
            {bikes.length} {bikes.length === 1 ? 'bike' : 'bikes'} · <span className="data-value" style={{ color: 'var(--color-text)' }}>{money(total)}</span>
          </span>
        )}
        <button onClick={() => setEditing('new')} className="text-[11px] font-semibold ml-1" style={{ color: 'var(--color-blue-text)' }}>+ Add bike</button>
      </div>

      {editing === 'new' && <PartForm bike onSave={onAdd} onCancel={() => setEditing(null)} />}

      {bikes.length === 0 && editing !== 'new' && (
        <p className="px-5 py-4 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          Bikes you&apos;d like, kept apart from the ones you ride. Add one here, or save a bike from a deal in Social.
        </p>
      )}

      <ul className={bikes.length ? 'py-1.5' : ''}>
        {bikes.map((b, i) => (
          <li key={b.id} style={i ? { borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.05)' } : undefined} data-testid="wishlist-bike">
            {editing === b.id ? (
              <PartForm part={b} bike onSave={patch => onUpdate(b.id, patch)} onCancel={() => setEditing(null)} />
            ) : (
              <div className="px-5 py-2 flex items-center gap-3 text-xs">
                <div className="min-w-0 flex-1">
                <button onClick={() => setEditing(b.id)} className="w-full text-left">
                  <span className="font-medium block truncate" style={{ color: 'var(--color-text)' }}>{b.name}</span>
                  <span className="block truncate text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
                    {[b.brand, b.condition, fromDealText(b)].filter(Boolean).join(' · ') || 'Wishlist'}
                  </span>
                </button>
                <SafeLink url={b.url} className="text-[11px] sm:hidden inline-flex mt-0.5" short />
                </div>
                <SafeLink url={b.url} className="text-[11px] shrink-0 hidden sm:inline-flex" testId="part-link" short />
                <span className="data-value w-16 text-right shrink-0" style={{ color: 'var(--color-text)' }}>{money(b.price)}</span>
                {confirmRemove === b.id ? (
                  <span className="flex gap-1 shrink-0">
                    <button onClick={async () => { if (await onRemove(b.id)) setConfirmRemove(null) }} className="text-[11px] px-2 py-0.5 rounded font-semibold"
                      style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Remove</button>
                    <button onClick={() => setConfirmRemove(null)} className="text-[11px] px-2 py-0.5 rounded"
                      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>Keep</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmRemove(b.id)} aria-label={`Remove ${b.name}`} className="text-sm shrink-0 opacity-40 hover:opacity-100"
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
