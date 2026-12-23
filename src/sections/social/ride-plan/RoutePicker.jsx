import { useState } from 'react'
import { loadMyRoutedRides, loadRideRoute, saveRoute } from '../../../services/groupRideApi'
import { useLoad } from '../../../hooks/useLoad'
import { gpxPoints, routeFromPoints, routeFromRide } from '../../../lib/groupRoute'
import { routeWords } from './rideWords'

const select = 'w-full rounded px-2.5 py-1.5 text-sm'
const style = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }

// Where the ride goes: a route the group already has, a .gpx file, or one of the rider's own
// rides. onChosen(makeRoute) where makeRoute() resolves the saved route's id.
export default function RoutePicker({ userId, groupId, routes, units, busy, onChosen }) {
  const rides = useLoad(userId, () => loadMyRoutedRides(userId))
  const [error, setError] = useState(null)

  function save(name, route) {
    if (route.error) { setError(route.error); return }
    setError(null)
    onChosen(() => saveRoute(groupId, name || 'Route', route))
  }

  async function fromFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > 10 * 1024 * 1024) { setError('That file is over 10 MB.'); return }
    save(file.name.replace(/\.gpx$/i, ''), routeFromPoints(gpxPoints(await file.text())))
  }

  async function fromRide(id) {
    const ride = rides.value.find(r => String(r.id) === id)
    if (!ride) return
    setError(null)
    try {
      const data = await loadRideRoute(userId, ride.id)
      save(ride.name, routeFromRide(data, data.radiusM))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-2.5">
      <p className="label">Add the route</p>
      {routes.length > 0 && (
        <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {groupId ? 'One your group has ridden' : 'One you’ve used before'}
          <select className={select} style={style} value="" disabled={busy}
            onChange={e => { const r = routes.find(x => x.id === e.target.value); if (r) onChosen(async () => r.id) }}>
            <option value="">Choose…</option>
            {routes.map(r => <option key={r.id} value={r.id}>{r.name} ({routeWords(r, units)})</option>)}
          </select>
        </label>
      )}
      <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
        A .gpx file
        <input type="file" accept=".gpx,application/gpx+xml" className="block mt-1 text-xs" disabled={busy} onChange={fromFile} />
      </label>
      <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
        One of your rides
        <select className={select} style={style} value="" disabled={busy || !rides.value?.length} onChange={e => fromRide(e.target.value)}>
          <option value="">
            {rides.status === 'error' ? rides.error : !rides.value ? 'Loading your rides…' : rides.value.length ? 'Choose…' : 'No rides with a route yet'}
          </option>
          {(rides.value ?? []).map(r => <option key={r.id} value={r.id}>{r.date} · {r.name}</option>)}
        </select>
        <span className="block mt-1">Its start and finish are cut off, so home isn’t shown. Rides from Strava and Garmin Connect can’t be used.</span>
      </label>
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
