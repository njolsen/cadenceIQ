import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import { loadGarage } from '../../../services/garageApi'
import { serviceReminders } from '../../equipment/serviceReminders'
import ServiceReminders from '../../../components/ServiceReminders'

// The Overview's service reminders (CIQ-23): parts near or past their limit, from the garage.
// Nothing shows while it loads or when every part is fine; Open goes to that bike in My Garage.
export default function GarageReminders() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const navigate = useNavigate()
  const [state, setState] = useState({ status: 'loading', reminders: [] })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let current = true
    loadGarage(userId)
      .then(g => { if (current) setState({ status: 'ready', reminders: serviceReminders(g) }) })
      .catch(() => { if (current) setState({ status: 'error', reminders: [] }) })
    return () => { current = false }
  }, [userId, reload])

  if (state.status === 'error') {
    return (
      <p className="text-[12px] px-1" style={{ color: 'var(--color-text-muted)' }}>
        Couldn&apos;t check your garage for parts to replace.{' '}
        <button onClick={() => setReload(n => n + 1)} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
      </p>
    )
  }
  return <ServiceReminders reminders={state.reminders} max={3} onOpen={r => navigate(`/equipment?bike=${r.bikeId}`)} openLabel="Open garage" />
}
