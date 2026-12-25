import { useCallback, useEffect, useState } from 'react'
import { addPart, loadParts } from '../../../services/partsApi'
import { addDeal, loadDeals, loadMyReports, markSold, removeDeal, renewDeal, reportDeal, updateDeal } from '../../../services/dealsApi'
import { blockRider } from '../../../services/friendsApi'
import { memberName } from '../groups'
import { onWishlist, wishlistFromDeal } from './deals'

// Deals and everything a rider can do with one (CIQ-275), for the feed and My profile.
// data is null while loading; error is set when the deals can't be read.
export default function useDeals(userId) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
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

  // Deals this rider has reported (CIQ-277), so the card says so; unreadable = none shown.
  const [reported, setReported] = useState(() => new Set())
  useEffect(() => {
    let current = true
    loadMyReports().then(r => { if (current) setReported(r) }).catch(() => {})
    return () => { current = false }
  }, [userId])

  const reload = useCallback(() => loadDeals()
    .then(d => { setError(null); setNow(Date.now()); setData(d) })
    .catch(err => setError(err.message)), [])
  useEffect(() => { reload() }, [reload])
  const retry = () => { setError(null); reload() }

  async function add(row) { await addDeal(row); await reload() }
  async function update(id, row) { await updateDeal(id, row); await reload() }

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

  // Everything a DealCard takes, apart from onEdit.
  const cardProps = deal => ({
    deal, now, rider: data?.riders[deal.userId], mine: deal.userId === userId, busy: busy === deal.id,
    saved: onWishlist(parts, deal), reported: reported.has(deal.id),
    onWishlist: () => saveToWishlist(deal),
    onReport: async (reason, note) => {
      await reportDeal(deal.id, reason, note)
      setReported(r => new Set([...r, deal.id]))
    },
    // Blocking hides each other's deals, groups' shared rides and friend requests both ways.
    onBlock: () => act(deal, () => blockRider(deal.userId),
      `Block ${memberName(data?.riders[deal.userId])}? You won’t see each other’s deals, and any friendship between you ends. You can unblock them in Friends.`),
    onSold: () => act(deal, () => markSold(deal.id, deal.status !== 'sold')),
    onRenew: () => act(deal, () => renewDeal(deal.id)),
    onDelete: () => act(deal, () => removeDeal(deal.id), `Delete ${deal.title}?`),
  })

  return { data, error, retry, actionError, now, add, update, cardProps }
}
