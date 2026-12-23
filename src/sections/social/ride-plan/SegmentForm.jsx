import { useEffect, useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { addSegment, setScoring } from '../../../services/groupRideApi'
import { SEGMENT, alongRoute, segmentError, segmentOf, segmentRow } from '../../../lib/groupRoute'
import ElevationStrip from './ElevationStrip'
import { distanceText } from './rideWords'

// Mark a new segment: its start and finish along the route, with the sliders or by tapping the
// map. onPreview(points | null) marks it on the map while it's being set.
export default function SegmentForm({ event, route, open, units, pick, onPreview, onSaved }) {
  const [form, setForm] = useState(null) // { name, startM, endM, end: which a tap moves, flat }
  const [seen, setSeen] = useState(pick)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const length = Math.round(open.length)

  // A new tap on the map moves the start or the finish, whichever is chosen.
  if (pick !== seen) {
    setSeen(pick)
    if (form && pick) {
      const at = Math.round(alongRoute(open, pick))
      setForm({ ...form, [form.end]: at, end: form.end === 'startM' ? 'endM' : 'startM' })
    }
  }

  const segment = useMemo(() => (form ? segmentOf(open, form.startM, form.endM) : null), [form, open])
  useEffect(() => { onPreview(segment?.points ?? null) }, [segment, onPreview])
  useEffect(() => () => onPreview(null), [onPreview])

  if (!form) {
    return (
      <button className="btn-ghost text-xs inline-flex items-center gap-1"
        onClick={() => setForm({ name: '', startM: Math.round(length * 0.25), endM: Math.round(Math.min(length, length * 0.25 + 1000)), end: 'startM', flat: false, safe: false })}>
        <Plus size={12} strokeWidth={1.75} /> New segment
      </button>
    )
  }

  const problem = segmentError(form, segment)
  const unchecked = segment.grade == null

  async function save(e) {
    e.preventDefault()
    if (problem) { setError(problem); return }
    if (unchecked && !form.flat) { setError('Tick that this stretch isn’t a descent.'); return }
    if (!form.safe) { setError('Tick that this stretch is safe to ride hard.'); return }
    setBusy(true)
    setError(null)
    try {
      const id = await addSegment(route, segmentRow(open, form))
      if (event.segmentIds.length < SEGMENT.PER_RIDE) await setScoring(event, id, true)
      setForm(null)
      await onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const slider = (key, label) => (
    <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
      {label} <span className="data-value" style={{ color: 'var(--color-text)' }}>{distanceText(form[key], units)}</span>
      <input type="range" className="w-full" min={0} max={length} step={20} value={form[key]} aria-label={label}
        onChange={e => setForm({ ...form, [key]: Number(e.target.value), end: key })} />
    </label>
  )

  return (
    <form onSubmit={save} className="space-y-2 rounded p-3" style={{ border: 'var(--border)' }}>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Slide the start and finish, or tap them on the map.</p>
      {open.elevations && <ElevationStrip open={open} startM={form.startM} endM={form.endM} />}
      {slider('startM', 'Start')}
      {slider('endM', 'Finish')}
      <p className="text-xs data-value">
        {distanceText(segment.lengthM, units)} long{segment.grade != null && ` · ${segment.grade.toFixed(1)}% average`}
      </p>
      <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
        Segment name
        <input className="w-full rounded px-2.5 py-1.5 text-sm" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }}
          value={form.name} maxLength={60} placeholder="The wall" onChange={e => setForm({ ...form, name: e.target.value })} />
      </label>
      {unchecked && (
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={form.flat} onChange={e => setForm({ ...form, flat: e.target.checked })} />
          This route has no elevation, so we can’t check: this stretch isn’t a descent.
        </label>
      )}
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={form.safe} onChange={e => setForm({ ...form, safe: e.target.checked })} />
        Nobody has to run a light or stop sign, or cross traffic, to ride this stretch hard.
      </label>
      {(error || (problem && form.name)) && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error ?? problem}</p>}
      <div className="flex gap-2">
        <button className="btn-primary text-xs" disabled={busy}>{busy ? 'Saving…' : 'Save segment'}</button>
        <button type="button" className="btn-ghost text-xs" onClick={() => { setForm(null); setError(null) }}>Cancel</button>
      </div>
    </form>
  )
}
