import { ThumbsUp } from 'lucide-react'
import { setKudos } from '../../services/feedApi'

// Kudos on a ride, shown at once and taken back if it can't be saved.
export default function KudosButton({ ride, onChange, onError }) {
  const kudos = () => {
    const on = !ride.kudoed
    onError(null)
    onChange({ kudoed: on, kudos: Math.max(0, ride.kudos + (on ? 1 : -1)) })
    setKudos(ride.id, on).catch(err => { onError(err.message); onChange({ kudoed: ride.kudoed, kudos: ride.kudos }) })
  }
  return (
    <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" aria-pressed={ride.kudoed}
      onClick={kudos} style={ride.kudoed ? { color: 'var(--color-blue-text)', borderColor: 'var(--color-blue)' } : undefined}>
      <ThumbsUp size={13} strokeWidth={1.75} /> Kudos <span className="data-value">{ride.kudos}</span>
    </button>
  )
}
