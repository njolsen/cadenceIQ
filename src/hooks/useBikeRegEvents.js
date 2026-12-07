import { useEffect, useState } from 'react'
import { BIKEREG_REGIONS, searchBikeReg } from '../services/bikeregApi'

/**
 * Loads BikeReg events while `enabled` is true. `region` is a BIKEREG_REGIONS entry or 'All'.
 * Re-fetches when either changes; stale responses are ignored.
 */
export function useBikeRegEvents(enabled, region) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setLoading(true)
    setError(null)
    searchBikeReg(region === 'All' ? BIKEREG_REGIONS : [region])
      .then(evts => { if (!cancelled) { setEvents(evts); setLoading(false) } })
      .catch(e => { if (!cancelled) { setError(String(e)); setLoading(false) } })
    return () => { cancelled = true }
  }, [enabled, region])

  return { events, loading, error }
}
