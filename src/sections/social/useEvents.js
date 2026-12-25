import { useCallback, useEffect, useState } from 'react'
import { addEvent, loadEventRiders, loadEvents, loadRosters, removeEvent, updateEvent } from '../../services/socialApi'

// Events that started in the last 90 days or are still to come, from friends and the rider's
// groups, with who's on them (CIQ-270), for the feed and My profile. data is null while loading.
export default function useEvents(groups) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [added, setAdded] = useState(null) // the event just posted: its route panel opens
  const [actionError, setActionError] = useState(null)
  const groupIds = groups.list.map(g => g.id).join(',')

  // The error clears when a load works; Retry clears it at once.
  const reload = useCallback(() => {
    const ids = groupIds ? groupIds.split(',') : []
    const since = new Date(Date.now() - 90 * 86400000).toISOString()
    return Promise.all([loadEvents({ since }), ids.length ? loadRosters(ids) : Promise.resolve({})])
      .then(async ([events, rosters]) => {
        const riders = await loadEventRiders(events.map(e => e.id))
        setError(null)
        setData({ events, rosters, riders })
      })
      .catch(err => setError(err.message))
  }, [groupIds])

  useEffect(() => { if (groups.status === 'ready') reload() }, [groups.status, reload])
  const retry = () => { setError(null); reload() }

  async function add(row, groupId) { setAdded((await addEvent(groupId, row)).id); await reload() }
  async function update(id, row) { await updateEvent(id, row); await reload() }
  async function remove(event) {
    if (!window.confirm(`Delete ${event.title}? Everyone's answers go with it.`)) return
    setActionError(null)
    try { await removeEvent(event.id); await reload() } catch (err) { setActionError(err.message) }
  }

  return { data, error, retry, reload, added, actionError, add, update, remove }
}
