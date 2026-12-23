import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'

const muted = { color: 'var(--color-text-muted)' }

// Settings → Emails (CIQ-91): the weekly parts email, off until the rider turns it on. The nightly
// job sends it (server/partsDigest.cjs) only when a part is at 80% or more of its limit, the same
// list as the reminders in My Garage. Signed in only: local-only mode has no email address.
export default function EmailDigestCard({ ref }) {
  const { profile, updateProfile } = useProfile()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const on = profile.partsDigest === true

  async function toggle() {
    setBusy(true); setError(null)
    try { await updateProfile({ partsDigest: !on }) }
    catch { setError("Couldn't save that. Try again.") }
    finally { setBusy(false) }
  }

  return (
    <section ref={ref} aria-label="Emails" className="rounded-2xl p-4 scroll-mt-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Weekly parts email</p>
          <p className="text-[11px] mt-0.5" style={muted}>
            Once a week, only when a part in My Garage is at 80% or more of its limit, so you can order it in time.
          </p>
        </div>
        <button role="switch" aria-checked={on} aria-label="Weekly parts email" onClick={toggle} disabled={busy}
          className="flex items-center gap-2 text-[13px] font-medium shrink-0">
          {on ? 'On' : 'Off'}
          <span className="relative w-10 h-6 rounded-full" style={{ backgroundColor: on ? 'var(--color-blue-text)' : 'var(--color-faint)', transition: 'background-color 150ms' }}>
            <span className="absolute top-1 w-4 h-4 rounded-full" style={{ left: on ? 20 : 4, backgroundColor: 'var(--color-white)', transition: 'left 150ms' }} />
          </span>
        </button>
      </div>
      {error && <p role="alert" className="text-[12px] mt-2" style={{ color: 'var(--color-pink-text)' }}>{error}</p>}
    </section>
  )
}
