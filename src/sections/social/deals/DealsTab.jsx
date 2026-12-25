import { useCallback, useEffect, useState } from 'react'
import { Plus, ShoppingBag } from 'lucide-react'
import { addPart, loadParts } from '../../../services/partsApi'
import { addDeal, loadDeals, markSold, removeDeal, renewDeal, updateDeal } from '../../../services/dealsApi'
import SocialEmpty from '../SocialEmpty'
import DealCard from './DealCard'
import DealForm from './DealForm'
import { FILTERS, filterDeals, ITEM_TYPES, onWishlist, wishlistFromDeal } from './deals'

// Social → Deals (CIQ-275): good prices riders found and their own bikes and parts for sale,
// for their friends or every CadenceIQ rider. 30 days each, then gone unless renewed.
export default function DealsTab({ userId, onOpenFriends }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null) // { kind } for a new one | deal id
  const [filter, setFilter] = useState('all')
  const [itemType, setItemType] = useState('')
  const [busy, setBusy] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  // The rider's own parts, to know which deals are on their wishlist already (CIQ-276). If they
  // can't be read the deals still show; saving then just can't tell what's saved.
  const [parts, setParts] = useState([])
  useEffect(() => {
    let current = true
    loadParts(userId).then(d => { if (current) setParts(d.parts) }).catch(() => {})
    return () => { current = false }
  }, [userId])

  const reload = useCallback(() => loadDeals()
    .then(d => { setError(null); setNow(Date.now()); setData(d) })
    .catch(err => setError(err.message)), [])
  useEffect(() => { reload() }, [reload])

  if (error) {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>
        <button className="btn-ghost text-xs" onClick={() => { setError(null); reload() }}>Retry</button>
      </div>
    )
  }
  if (!data) return <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading deals…</p>

  async function save(row) {
    if (editing?.kind) await addDeal(row)
    else await updateDeal(editing, row)
    setEditing(null)
    await reload()
  }

  async function act(deal, fn, confirmText) {
    if (confirmText && !window.confirm(confirmText)) return
    setActionError(null)
    setBusy(deal.id)
    try { await fn(); await reload() } catch (err) { setActionError(err.message) } finally { setBusy(null) }
  }

  async function saveToWishlist(deal) {
    setActionError(null)
    setBusy(deal.id)
    try { const saved = await addPart(userId, wishlistFromDeal(deal)); setParts(p => [...p, saved]) }
    catch (err) { setActionError(err.message) }
    finally { setBusy(null) }
  }

  const shown = filterDeals(data.deals, { filter, itemType }, userId)
  const newButtons = !editing?.kind && (
    <>
      <button type="button" className="btn-primary text-xs inline-flex items-center gap-1" onClick={() => setEditing({ kind: 'link' })}>
        <Plus size={12} strokeWidth={1.75} aria-hidden="true" /> Share a deal
      </button>
      <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1" onClick={() => setEditing({ kind: 'listing' })}>
        <Plus size={12} strokeWidth={1.75} aria-hidden="true" /> Sell my own
      </button>
    </>
  )

  return (
    <div className="space-y-4">
      {editing?.kind && (
        <div className="card p-0 overflow-hidden">
          <p className="section-title px-5 py-3">New post</p>
          <DealForm kind={editing.kind} onSave={save} onCancel={() => setEditing(null)} />
        </div>
      )}
      {data.deals.length === 0 && !editing && (
        <SocialEmpty icon={ShoppingBag} testId="deals-empty" title="No deals yet" actions={newButtons}>
          <p>Found a good price on wheels or a bike? Share the link. Selling your own? List it for your friends or every CadenceIQ rider.</p>
          <p>Only friends’ deals and ones posted for everyone show here. <button type="button" className="underline" onClick={onOpenFriends}>Add friends</button></p>
        </SocialEmpty>
      )}
      {data.deals.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {FILTERS.map(f => (
              <button key={f.key} type="button" aria-pressed={filter === f.key} className={`tab-pill ${filter === f.key ? 'active' : ''}`}
                onClick={() => setFilter(f.key)}>{f.label}</button>
            ))}
          </div>
          <select aria-label="Type" className="rounded px-2 py-1 text-xs" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
            value={itemType} onChange={e => setItemType(e.target.value)}>
            <option value="">Any type</option>
            {ITEM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <span className="flex-1" />
          {newButtons}
        </div>
      )}
      {actionError && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{actionError}</p>}
      {data.deals.length > 0 && !shown.length && (
        <p className="text-sm" style={{ color: 'var(--color-text-muted)' }} data-testid="deals-none">Nothing here for that filter.</p>
      )}
      {shown.map(deal => (editing === deal.id ? (
        <div key={deal.id} className="card p-0 overflow-hidden">
          <p className="section-title px-5 py-3">Edit</p>
          <DealForm deal={deal} onSave={save} onCancel={() => setEditing(null)} />
        </div>
      ) : (
        <DealCard key={deal.id} deal={deal} rider={data.riders[deal.userId]} mine={deal.userId === userId} now={now} busy={busy === deal.id}
          saved={onWishlist(parts, deal)} onWishlist={() => saveToWishlist(deal)}
          onEdit={() => setEditing(deal.id)}
          onSold={() => act(deal, () => markSold(deal.id, deal.status !== 'sold'))}
          onRenew={() => act(deal, () => renewDeal(deal.id))}
          onDelete={() => act(deal, () => removeDeal(deal.id), `Delete ${deal.title}?`)} />
      )))}
    </div>
  )
}
