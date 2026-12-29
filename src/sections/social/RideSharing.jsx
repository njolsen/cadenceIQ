import { useState } from 'react'
import RouteLine from '../../components/RouteLine'
import { useLoad } from '../../hooks/useLoad'
import { decodeRoute } from '../../lib/route'
import { SHARE } from '../../lib/rideShare'
import { loadRoutePreview, loadSharing, saveSharing } from '../../services/feedApi'

const AUDIENCES = [
  { id: false, label: 'Only me', note: 'Where everyone starts. Nothing appears for anyone else.' },
  { id: true, label: 'My followers', note: 'New rides appear for riders you’ve approved.' },
]
const muted = { color: 'var(--color-text-muted)' }

// Who sees the rider's rides and what they see (CIQ-125), saved on Save in ride_sharing.
export default function RideSharing({ userId, onDone }) {
  const saved = useLoad(userId, () => loadSharing(userId))
  if (saved.status === 'error') {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{saved.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={saved.reload}>Retry</button>
        <button type="button" className="btn-ghost text-xs" onClick={() => onDone(false)}>Back to the feed</button>
      </div>
    )
  }
  if (saved.status !== 'ready') return <p className="text-sm" style={muted}>Loading your ride sharing…</p>
  return <SharingForm userId={userId} saved={saved.value} onDone={onDone} />
}

function SharingForm({ userId, saved, onDone }) {
  const [s, setS] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const preview = useLoad(s.showRoute ? String(s.privacyM) : null, () => loadRoutePreview(s.privacyM), { keep: true })
  const patch = p => setS(v => ({ ...v, ...p }))

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await saveSharing(userId, s)
      onDone(true)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const check = (label, note, value, set) => (
    <label className="flex items-start gap-3 cursor-pointer py-1">
      <input type="checkbox" className="mt-1" checked={value} onChange={e => set(e.target.checked)} />
      <span className="text-sm">{label}<span className="block text-[12px]" style={muted}>{note}</span></span>
    </label>
  )
  const full = preview.value?.full ? [decodeRoute(preview.value.full)] : []
  const shared = (preview.value?.shared ?? []).map(decodeRoute)

  return (
    <div className="max-w-xl space-y-3">
      <h2 className="text-lg font-semibold">Ride sharing</h2>
      <fieldset className="card px-4 py-3 space-y-2">
        <legend className="sr-only">Who sees your rides</legend>
        <p className="section-title">Who sees your rides</p>
        {AUDIENCES.map(a => (
          <label key={a.label} className="flex items-start gap-3 cursor-pointer rounded px-3 py-2"
            style={{ border: s.friends === a.id ? '1px solid var(--color-blue)' : 'var(--border)' }}>
            <input type="radio" name="audience" className="mt-1" checked={s.friends === a.id} onChange={() => patch({ friends: a.id })} />
            <span className="text-sm font-semibold">{a.label}<span className="block text-[12px] font-normal" style={muted}>{a.note}</span></span>
          </label>
        ))}
        <p className="text-[12px]" style={muted}>Applies to rides from now on. You can hide any single ride.</p>
      </fieldset>

      <div className="card px-4 py-3 space-y-3">
        <p className="section-title">Your route</p>
        {check('Show the route', 'Off: others see the numbers only.', s.showRoute, v => patch({ showRoute: v }))}
        {s.showRoute && (
          <>
            <div>
              <p className="text-sm font-semibold mb-1">Hide near your start and finish</p>
              <div className="flex rounded overflow-hidden" style={{ border: 'var(--border)' }} role="group" aria-label="Hide near your start and finish">
                {SHARE.RADII.map(m => (
                  <button key={m} type="button" aria-pressed={s.privacyM === m} onClick={() => patch({ privacyM: m })}
                    className="flex-1 min-h-[36px] text-sm data-value"
                    style={s.privacyM === m ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' } : undefined}>
                    {m === 1000 ? '1 km' : `${m} m`}
                  </button>
                ))}
              </div>
              <p className="text-[12px] mt-1" style={muted}>Nothing that close to where a ride starts or ends is shown, even if you pass back through.</p>
            </div>
            {preview.status === 'error' && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{preview.error}</p>}
            {preview.value && !preview.value.full && <p className="text-[12px]" style={muted}>A preview appears here once you have a ride with a route.</p>}
            {full.length > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <Preview title="You see" pieces={full} />
                <Preview title="Others see" pieces={shared} />
              </div>
            )}
          </>
        )}
      </div>

      <div className="card px-4 py-3">
        <p className="section-title">Numbers</p>
        {check('Power', 'Average power, TSS and the indoor workout’s shape.', s.showPower, v => patch({ showPower: v }))}
        {check('Heart rate', 'Health data. Off unless you turn it on.', s.showHr, v => patch({ showHr: v }))}
      </div>

      <p className="text-[12px]" style={muted}>Rides from Strava or Garmin Connect are never shown to others.</p>
      {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-ghost" onClick={() => onDone(false)} disabled={busy}>Cancel</button>
      </div>
    </div>
  )
}

function Preview({ title, pieces }) {
  return (
    <div>
      <p className="text-sm font-semibold mb-1">{title}</p>
      <div className="h-28 rounded" style={{ backgroundColor: 'var(--color-bg)' }}>
        {pieces.length ? <RouteLine pieces={pieces} /> : <p className="text-[12px] p-2" style={muted}>No route: too little is left.</p>}
      </div>
    </div>
  )
}
