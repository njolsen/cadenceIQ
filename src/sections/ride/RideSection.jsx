import DevicesCard from '../../components/devices/DevicesCard'
import RideToday from './RideToday'

// Ride (CIQ-207): where an indoor ride starts. Get the trainer and sensors connected here, next to
// what's planned today, instead of in Settings. The workout player (CIQ-199) starts from here.
export default function RideSection() {
  return (
    <div style={{ backgroundColor: 'var(--color-bg)', minHeight: '100%' }}>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        <h1 className="text-lg font-semibold">Ride indoors</h1>
        <RideToday />
        <div className="card p-4">
          <DevicesCard />
        </div>
      </div>
    </div>
  )
}
