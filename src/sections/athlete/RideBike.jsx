import { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { loadBikes } from '../../services/garageApi'
import { setRideBike } from '../../services/ridesApi'
import { bikeFor } from '../../lib/rideBikes'
import { BIKE_TYPES } from '../equipment/garageData'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }
const HOW = { strava: 'from Strava', default: 'your usual bike' }

// The bike a ride was on, in its detail (CIQ-118): what lib/rideBikes.js decided, and a picker
// that saves the rider's choice on every copy of the ride (activities.bike_id). "Automatic" clears
// it, back to Strava's bike or the default one. onSaved() reloads the rides. Signed in only.
export default function RideBike({ act, onSaved }) {
  const { user } = useAuth()
  const [bikes, setBikes] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [chosen, setChosen] = useState(act.bike_id ?? null)

  useEffect(() => {
    let current = true
    loadBikes(user.id).then(b => { if (current) setBikes(b.filter(x => BIKE_TYPES.includes(x.type))) }).catch(() => { if (current) setBikes([]) })
    return () => { current = false }
  }, [user.id])

  if (!bikes?.length) return null
  const auto = bikeFor([{ ...act, bike_id: null }], bikes)
  const autoName = auto ? `${bikes.find(b => b.id === auto.bikeId)?.name} (${HOW[auto.how]})` : 'no bike'
  const ids = [act.id, ...(act.merged_ids ?? [])]

  async function choose(bikeId) {
    setSaving(true); setError(null)
    try {
      await setRideBike(user.id, ids, bikeId)
      setChosen(bikeId)
      onSaved?.()
    } catch (err) { setError(err.message) }
    setSaving(false)
  }

  return (
    <div className="flex items-center justify-between gap-3 py-2.5" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <span className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Bike</span>
      <div className="text-right">
        <select className="text-xs rounded-lg px-2 py-1 outline-none max-w-[220px]" style={fieldStyle}
          value={chosen ?? ''} disabled={saving} onChange={e => choose(e.target.value || null)}>
          <option value="">Automatic: {autoName}</option>
          {bikes.filter(b => !b.retiredOn || b.id === chosen).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {error && <p className="text-[11px] mt-1" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      </div>
    </div>
  )
}
