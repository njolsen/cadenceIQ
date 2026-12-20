import { useEffect, useState } from 'react'
import { START_RIDE } from '../../lib/ride/ride'
import RideView from './RideView'

// Opens the ride view when a screen calls startRide(workout) (CIQ-199): Ride it on a planned
// workout in the calendar or on today's choices. Lives in AppShell, inside DevicesProvider.
export default function RideGate() {
  const [workout, setWorkout] = useState(null)
  useEffect(() => {
    const open = e => setWorkout(e.detail)
    window.addEventListener(START_RIDE, open)
    return () => window.removeEventListener(START_RIDE, open)
  }, [])
  if (!workout) return null
  return <RideView key={workout.id ?? workout.name} workout={workout} onClose={() => setWorkout(null)} />
}
