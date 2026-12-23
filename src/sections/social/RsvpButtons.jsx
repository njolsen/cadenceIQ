import { useState } from 'react'
import { setRsvp } from '../../services/socialApi'

// Going / Maybe. Tapping the answer already given takes it back.
export default function RsvpButtons({ eventId, userId, mine, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function answer(status) {
    setBusy(true)
    setError(null)
    try {
      await setRsvp(eventId, userId, mine === status ? null : status)
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shrink-0">
      <div className="flex gap-1.5">
        {[['going', 'Going'], ['maybe', 'Maybe']].map(([status, word]) => (
          <button key={status} type="button" disabled={busy} aria-pressed={mine === status} onClick={() => answer(status)}
            className="text-xs px-2.5 py-1 rounded"
            style={mine === status
              ? { backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)', border: '1px solid var(--color-blue-text)' }
              : { border: 'var(--border)', color: 'var(--color-text)' }}>
            {word}
          </button>
        ))}
      </div>
      {error && <p className="text-xs mt-1" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
