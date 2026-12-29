import { useState } from 'react'
import { LocateFixed } from 'lucide-react'
import { currentPosition } from '../../lib/geo'
import { NATIVE } from '../../lib/native'

// 'Use my location', on the website (the iPhone app hasn't asked iOS for location, so there the
// point is set on the map). onPick([lat, lon]).
export default function LocationButtons({ onPick, children }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function locate() {
    setBusy(true)
    setError(null)
    try { onPick(await currentPosition()) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {!NATIVE && (
          <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5" disabled={busy} onClick={locate}>
            <LocateFixed size={14} strokeWidth={1.75} aria-hidden="true" /> {busy ? 'Finding you…' : 'Use my location'}
          </button>
        )}
        {children}
      </div>
      {error && <p className="text-xs mt-1" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
