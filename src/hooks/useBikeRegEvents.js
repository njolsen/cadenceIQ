import { useLoad } from './useLoad'
import { BIKEREG_REGIONS, searchBikeReg } from '../services/bikeregApi'

/**
 * Loads BikeReg events while `enabled` is true. `region` is a BIKEREG_REGIONS entry or 'All'.
 * Re-fetches when either changes; stale responses are ignored.
 */
export function useBikeRegEvents(enabled, region) {
  // The last region's events stay up while another loads, as before.
  const loaded = useLoad(enabled ? region : null, () => searchBikeReg(region === 'All' ? BIKEREG_REGIONS : [region]), { keep: true })
  return { events: loaded.value ?? [], loading: loaded.status === 'loading', error: loaded.status === 'error' ? loaded.error : null }
}
