import { useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { loadSharing, setOnScoreboard } from '../../services/feedApi'

const muted = { color: 'var(--color-text-muted)' }

// Whether the rider's points show to others (CIQ-249): off until they turn it on.
export default function ScoreboardOptIn({ userId, onChanged, bare }) {
  const saved = useLoad(userId ? `board-optin:${userId}` : null, () => loadSharing(userId))
  const [on, setOn] = useState(null) // as tapped
  const [error, setError] = useState(null)
  const checked = on ?? saved.value?.onScoreboard ?? false

  async function change(e) {
    const next = e.target.checked
    setOn(next)
    setError(null)
    try {
      await setOnScoreboard(userId, next)
      onChanged?.()
    } catch (err) {
      setOn(!next)
      setError(err.message)
    }
  }

  return (
    <section className={`${bare ? '' : 'card'} px-5 py-4 space-y-2`} aria-label="Your place on the scoreboard">
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" className="mt-1" checked={checked} disabled={saved.status !== 'ready'} onChange={change} />
        <span className="text-sm">Show me on the scoreboard
          <span className="block text-[12px]" style={muted}>Riders who can see an event you were timed on see your points from it.</span>
        </span>
      </label>
      {(error ?? (saved.status === 'error' && saved.error)) && (
        <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error ?? saved.error}</p>
      )}
    </section>
  )
}
