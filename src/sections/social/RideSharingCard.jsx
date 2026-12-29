import { Settings2 } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import { useLoad } from '../../hooks/useLoad'
import { loadSharing } from '../../services/feedApi'

const muted = { color: 'var(--color-text-muted)' }

// Who sees the rider's rides in the feed, in words, with the way to change it (CIQ-311): a setting
// beside the feed, not one of the posts.
export default function RideSharingCard({ userId, onSharing }) {
  const settings = useLoad(userId ? `sharing:${userId}` : null, () => loadSharing(userId))
  const words = settings.status === 'error' ? 'Couldn’t load your sharing'
    : settings.status !== 'ready' ? 'Loading…'
    : settings.value.friends ? 'Sharing with your followers' : 'Only you see your rides'

  return (
    <section className="card p-4 space-y-2" aria-label="Ride sharing">
      <CardHeader icon={Settings2} title="Ride sharing" tone="grey" />
      <p className="text-sm" style={muted} data-testid="sharing-state">{words}</p>
      <button type="button" className="btn-ghost text-xs min-h-[36px] px-0" style={{ color: 'var(--color-blue-text)' }} onClick={onSharing}>Change who sees your rides</button>
    </section>
  )
}
