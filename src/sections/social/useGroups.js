import { useCallback, useEffect, useState } from 'react'
import { loadMyGroups, socialAvailable } from '../../services/socialApi'

// The rider's groups, shared by the feed, groups and the scoreboard. → { list, status, error, reload }
// status: 'idle' (not available) | 'loading' | 'ready' | 'error'
export default function useGroups(userId) {
  const available = socialAvailable(userId)
  const [state, setState] = useState({ list: [], status: available ? 'loading' : 'idle', error: null })

  const fetchGroups = useCallback(() => {
    if (!available) return Promise.resolve()
    return loadMyGroups(userId)
      .then(list => setState({ list, status: 'ready', error: null }))
      .catch(err => setState(s => ({ ...s, status: 'error', error: err.message })))
  }, [available, userId])

  useEffect(() => { fetchGroups() }, [fetchGroups])

  // Again after a change or Retry: loading only while there's nothing to show.
  const reload = () => {
    if (available) setState(s => ({ ...s, status: s.list.length ? s.status : 'loading', error: null }))
    return fetchGroups()
  }

  return { ...state, reload }
}
