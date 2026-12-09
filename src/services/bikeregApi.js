import { apiFetch } from './apiFetch'
// BikeReg race search. Requests go through the Vite proxy → Express (server/server.cjs) on :3001.

export const BIKEREG_REGIONS = ['Northeast', 'New England', 'Mid Atlantic', 'Southeast', 'South Central', 'Midwest', 'Rocky Mountain', 'Northwest', 'Southwest']

/** Events for one BikeReg region: [{ id, name, date, location, eventType, ... }] */
export async function searchBikeRegRegion(region) {
  const res = await apiFetch(`/api/bikereg/search?region=${encodeURIComponent(region)}`)
  if (!res.ok) throw (await res.json().catch(() => ({}))).error || 'Failed'
  const data = await res.json()
  return data.events ?? []
}

/** Events across several regions, de-duplicated by id and sorted by date. */
export async function searchBikeReg(regions) {
  const results = await Promise.all(regions.map(searchBikeRegRegion))
  const seen = new Set()
  return results.flat()
    .filter(e => (seen.has(e.id) ? false : (seen.add(e.id), true)))
    .sort((a, b) => a.date.localeCompare(b.date))
}

// BikeReg reports 'Criterium' and 'Road Race' separately; the UI groups them as 'Road'.
const ROAD_TYPES = new Set(['Criterium', 'Road Race'])

/** Type-filter chips for a result set: ['All', ...distinct types, road types merged]. */
export function bikeRegTypeOptions(events) {
  const types = new Set(events.map(e => (ROAD_TYPES.has(e.eventType) ? 'Road' : e.eventType)))
  return ['All', ...Array.from(types).sort()]
}

/**
 * Filter by type chip and free-text query (name or location), sorted by date.
 * Pass `fromDate` ('YYYY-MM-DD') to drop past and undated events.
 */
export function filterBikeRegEvents(events, { type = 'All', query = '', fromDate } = {}) {
  const q = query.trim().toLowerCase()
  return events
    .filter(e => {
      if (fromDate && (!e.date || e.date < fromDate)) return false
      const matchType = type === 'All' || (type === 'Road' ? ROAD_TYPES.has(e.eventType) : e.eventType === type)
      const matchQuery = !q || e.name.toLowerCase().includes(q) || e.location.toLowerCase().includes(q)
      return matchType && matchQuery
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}
