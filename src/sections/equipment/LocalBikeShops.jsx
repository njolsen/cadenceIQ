import { useState } from 'react'
import { currentPosition } from '../../lib/geo'
import { NATIVE } from '../../lib/native'

// Nearby bike shops from OpenStreetMap (Overpass), found from the rider's location: the browser's
// on the website, iOS's in the app (CIQ-331, lib/geo.js currentPosition).
export default function LocalBikeShops() {
  const [state, setState] = useState({ status: 'idle', shops: [], city: '' })

  function findShops() {
    setState({ status: 'locating', shops: [], city: '' })
    currentPosition().then(
      async ([lat, lon]) => {
        setState(s => ({ ...s, status: 'loading' }))
        try {
          const query = `[out:json][timeout:15];(node["shop"="bicycle"](around:12000,${lat},${lon});way["shop"="bicycle"](around:12000,${lat},${lon}););out center 8;`
          const res   = await fetch('https://overpass-api.de/api/interpreter', {
            method: 'POST', body: query,
          })
          const data  = await res.json()
          const shops = data.elements.map(el => {
            const t = el.tags ?? {}
            return {
              name:    t.name ?? 'Bike Shop',
              address: [t['addr:housenumber'], t['addr:street'], t['addr:city']].filter(Boolean).join(' ') || null,
              phone:   t.phone ?? t['contact:phone'] ?? null,
              email:   t.email ?? t['contact:email'] ?? null,
              website: t.website ?? t['contact:website'] ?? null,
              lat:     el.lat ?? el.center?.lat ?? lat,
              lon:     el.lon ?? el.center?.lon ?? lon,
            }
          })
          // rough city from reverse geocode using Nominatim (free, no key)
          const geo  = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`)
          const geoJ = await geo.json()
          const city = geoJ.address?.city ?? geoJ.address?.town ?? geoJ.address?.county ?? ''
          setState({ status: 'done', shops, city })
        } catch {
          setState({ status: 'error', shops: [], city: '' })
        }
      },
      () => setState({ status: 'denied', shops: [], city: '' })
    )
  }

  return (
    <div className="card p-5 min-w-0">
      <div className="flex items-end justify-between gap-3 mb-3">
        <div>
          <p className="section-title mb-0.5">Local bike shops</p>
          {state.city && <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Near {state.city}</p>}
        </div>
        {state.status !== 'loading' && state.status !== 'locating' && (
          <button onClick={findShops} className="btn-ghost text-xs px-3 py-1.5 rounded flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
              <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.3"/>
              <circle cx="6" cy="6" r="1.5" fill="currentColor"/>
            </svg>
            {state.status === 'done' ? 'Refresh' : 'Find shops near me'}
          </button>
        )}
      </div>

      {/* States */}
      {(state.status === 'locating' || state.status === 'loading') && (
        <div className="flex items-center gap-2 py-6 justify-center" style={{ color: 'var(--color-text-muted)' }}>
          <div className="w-4 h-4 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: 'var(--color-blue)', borderTopColor: 'transparent' }} />
          <span className="text-sm">{state.status === 'locating' ? 'Getting your location…' : 'Searching for shops…'}</span>
        </div>
      )}
      {state.status === 'idle' && (
        <div className="rounded-xl py-6 px-4 text-center" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: '0.5px dashed var(--color-border)' }}>
          <p className="text-sm font-medium mb-1">Find nearby shops</p>
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Search for bike shops within 12 km. Your location goes to OpenStreetMap for the search and isn't saved.</p>
        </div>
      )}
      {state.status === 'denied' && (
        <p className="text-xs py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>{NATIVE ? 'Location is off for CadenceIQ. Turn it on in Settings → CadenceIQ → Location.' : 'Location access was denied. Enable it in your browser to use this feature.'}</p>
      )}
      {state.status === 'error' && (
        <p className="text-xs py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>Couldn't load shops. Check your connection and try again.</p>
      )}
      {state.status === 'done' && state.shops.length === 0 && (
        <p className="text-xs py-4 text-center" style={{ color: 'var(--color-text-muted)' }}>No bike shops found in OpenStreetMap within 12 km. Try a local search instead.</p>
      )}
      {state.status === 'done' && state.shops.length > 0 && (
        <div className="space-y-2">
          {state.shops.map((shop, i) => (
            <div key={i} className="rounded-xl px-4 py-3" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
              <p className="text-sm font-semibold mb-0.5" style={{ color: 'var(--color-text)' }}>{shop.name}</p>
              {shop.address && <p className="text-xs mb-1" style={{ color: 'var(--color-text-muted)' }}>{shop.address}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-0.5">
                {shop.phone && (
                  <a href={`tel:${shop.phone}`} className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 2.5C2.5 2 3.5 1.5 4 2l1.5 2L4 5.5C4.5 6.5 5.5 7.5 6.5 8l1.5-1.5 2 1.5c.5.5 0 1.5-.5 2C6 12 0 6 2 2.5z" stroke="currentColor" strokeWidth="1.2"/></svg>
                    {shop.phone}
                  </a>
                )}
                {shop.email && (
                  <a href={`mailto:${shop.email}`} className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><rect x="1" y="2.5" width="10" height="7" rx="1" stroke="currentColor" strokeWidth="1.2"/><path d="M1 3l5 4 5-4" stroke="currentColor" strokeWidth="1.2"/></svg>
                    {shop.email}
                  </a>
                )}
                {shop.website && (
                  <a href={shop.website} target="_blank" rel="noopener noreferrer" className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }}>
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.2"/><path d="M6 1.5C6 1.5 4 4 4 6s2 4.5 2 4.5M6 1.5C6 1.5 8 4 8 6s-2 4.5-2 4.5M1.5 6h9" stroke="currentColor" strokeWidth="1.2"/></svg>
                    Website
                  </a>
                )}
                <a href={`https://www.google.com/maps/search/bike+shop/@${shop.lat},${shop.lon},15z`} target="_blank" rel="noopener noreferrer"
                  className="text-xs font-medium flex items-center gap-1" style={{ color: 'var(--color-text-muted)' }}>
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M6 1C4.07 1 2.5 2.57 2.5 4.5c0 2.78 3.5 6.5 3.5 6.5s3.5-3.72 3.5-6.5C9.5 2.57 7.93 1 6 1z" stroke="currentColor" strokeWidth="1.2"/><circle cx="6" cy="4.5" r="1.2" stroke="currentColor" strokeWidth="1.2"/></svg>
                  Map
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
