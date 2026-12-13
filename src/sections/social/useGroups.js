import { useCallback, useEffect, useState } from 'react'
import { loadMyGroups, socialAvailable } from '../../services/socialApi'

// The rider's groups, shared by the Groups and Events tabs. → { list, status, error, reload }
// status: 'idle' (not available) | 'loading' | 'ready' | 'error'
export default function useGroups(userId) {
  const available = socialAvailable(userId)
  const [state, setState] = useState({ list: [], status: available ? 'loading' : 'idle', error: null })

  const reload = useCallback(() => {
    if (!available) return Promise.resolve()
    setState(s => ({ ...s, status: s.list.length ? s.status : 'loading', error: null }))
    return loadMyGroups(userId)
      .then(list => setState({ list, status: 'ready', error: null }))
      .catch(err => setState(s => ({ ...s, status: 'error', error: err.message })))
  }, [available, userId])

  useEffect(() => { reload() }, [reload])

  return { ...state, reload }
}
