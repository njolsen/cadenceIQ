import { useCallback, useEffect, useState } from 'react'
import { addEvent, loadEventRiders, loadEvents, removeEvent, socialAvailable, updateEvent } from '../../services/socialApi'

// Events that started in the last 90 days or are still to come, the rider's own and those of
// riders they follow, with who's on them (CIQ-270), for the feed and My profile. data is null
// while loading.
export default function useEvents(userId) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [added, setAdded] = useState(null) // the event just posted: its route panel opens
  const [actionError, setActionError] = useState(null)
  const available = socialAvailable(userId)

  // The error clears when a load works; Retry clears it at once.
  const reload = useCallback(() => {
    const since = new Date(Date.now() - 90 * 86400000).toISOString()
    return loadEvents({ since })
      .then(async events => {
        const riders = await loadEventRiders(events.map(e => e.id))
        setError(null)
        setData({ events, riders })
      })
      .catch(err => setError(err.message))
  }, [])

  useEffect(() => { if (available) reload() }, [available, reload])
  const retry = () => { setError(null); reload() }

  async function add(row) { setAdded((await addEvent(row)).id); await reload() }
  async function update(id, row) { await updateEvent(id, row); await reload() }
  async function remove(event) {
    if (!window.confirm(`Delete ${event.title}? Everyone's answers go with it.`)) return
    setActionError(null)
    try { await removeEvent(event.id); await reload() } catch (err) { setActionError(err.message) }
  }

  return { data, error, retry, reload, added, actionError, add, update, remove }
}
