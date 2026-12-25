import { useCallback, useEffect, useState } from 'react'
import { addPart, loadParts } from '../../../services/partsApi'
import { addDeal, loadDeals, loadMyReports, markSold, removeDeal, renewDeal, reportDeal, updateDeal } from '../../../services/dealsApi'
import { blockRider } from '../../../services/friendsApi'
import { dealPhotoUrls, deleteDealPhotos, saveDealPhotos } from '../../../services/dealPhotosApi'
import { loadQuestions, postQuestion, removeQuestion } from '../../../services/dealQuestionsApi'
import { memberName } from '../groups'
import { onWishlist, photosChanged, wishlistFromDeal } from './deals'
import { QUESTIONS_CHANGED } from './questions'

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

  // Listing photos (CIQ-278): signed for an hour each load; unsigned ones just don't show.
  const [photoUrls, setPhotoUrls] = useState({})
  // Questions on the loaded deals (CIQ-279); unreadable = the deals still show, without them.
  const [questions, setQuestions] = useState({ byDeal: {}, riders: {} })
  const reloadQuestions = useCallback(ids => loadQuestions(ids).then(setQuestions).catch(() => {}), [])
  const reload = useCallback(() => loadDeals()
    .then(d => {
      setError(null); setNow(Date.now()); setData(d)
      dealPhotoUrls(d.deals.flatMap(x => x.photos)).then(setPhotoUrls).catch(() => {})
      reloadQuestions(d.deals.map(x => x.id))
    })
    .catch(err => setError(err.message)), [reloadQuestions])
  useEffect(() => { reload() }, [reload])
  const retry = () => { setError(null); reload() }

  // photos: a listing's photos as DealForm holds them (CIQ-278). A new listing is posted first
  // (its photos need its id); if its photos then fail it stays posted and says so, rather than
  // keeping the form open to post it twice.
  async function add(row, photos = []) {
    setActionError(null)
    const deal = await addDeal(row)
    if (photos.length) {
      try { await saveDealPhotos(userId, deal, photos) }
      catch (err) { setActionError(`Your listing is posted, but its photos didn’t save: ${err.message.replace(/\.$/, '')}. Edit it to add them again.`) }
    }
    await reload()
  }
  async function update(id, row, photos = []) {
    const deal = data.deals.find(d => d.id === id)
    await updateDeal(id, row)
    if (deal?.kind === 'listing' && photosChanged(deal.photos, photos)) await saveDealPhotos(userId, deal, photos)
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

  // Everything a DealCard takes, apart from onEdit.
  const cardProps = deal => ({
    deal, now, photoUrls, rider: data?.riders[deal.userId], mine: deal.userId === userId, busy: busy === deal.id, userId,
    questions: questions.byDeal[deal.id] ?? [], questionRiders: { ...questions.riders, ...data?.riders },
    // Errors are shown by the questions box itself, so these throw.
    // QUESTIONS_CHANGED: the waiting counts on Social and My profile load again (CIQ-295).
    onAsk: async (body, parentId) => { await postQuestion(deal.id, body, parentId); await reloadQuestions(data.deals.map(x => x.id)); window.dispatchEvent(new Event(QUESTIONS_CHANGED)) },
    onDeleteQuestion: async id => { await removeQuestion(id); await reloadQuestions(data.deals.map(x => x.id)); window.dispatchEvent(new Event(QUESTIONS_CHANGED)) },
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
    // Its photos first, so a listing is never deleted with its photos still stored (CIQ-278).
    onDelete: () => act(deal, async () => { await deleteDealPhotos(userId, deal.id); await removeDeal(deal.id) }, `Delete ${deal.title}?`),
  })

  return { data, error, retry, actionError, now, photoUrls, add, update, cardProps }
}
