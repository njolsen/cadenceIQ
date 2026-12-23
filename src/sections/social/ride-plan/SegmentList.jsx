import { segmentWords } from './rideWords'
import { SEGMENT } from '../../../lib/groupRoute'

// The route's segments: which ones score on this ride. Tap a name to see it on the map.
export default function SegmentList({ segments, scoring, shown, units, busy, planning, userId, onShow, onScore, onDelete }) {
  const list = planning ? segments : segments.filter(s => scoring.includes(s.id))
  const full = scoring.length >= SEGMENT.PER_RIDE
  return (
    <div>
      <p className="label">Scoring segments · {scoring.length}</p>
      {list.length === 0 && (
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {planning ? 'None yet. Mark one below.' : 'None picked yet.'}
        </p>
      )}
      <ul aria-label="Scoring segments">
        {list.map(s => (
          <li key={s.id} className="flex items-center gap-2 py-1.5" style={{ borderTop: 'var(--border)' }}>
            {planning && (
              <input type="checkbox" aria-label={`${s.name} scores`} checked={scoring.includes(s.id)}
                disabled={busy || (full && !scoring.includes(s.id))} onChange={e => onScore(s.id, e.target.checked)} />
            )}
            <button className="flex-1 min-w-0 text-left" aria-pressed={shown === s.id} onClick={() => onShow(s.id)}>
              <span className={`text-sm ${shown === s.id ? 'font-semibold' : ''}`}>{s.name}</span>
              <span className="block text-[12px] data-value" style={{ color: 'var(--color-text-muted)' }}>{segmentWords(s, units)}</span>
            </button>
            {planning && s.userId === userId && (
              <button className="text-xs underline" style={{ color: 'var(--color-bad-text)' }} disabled={busy} onClick={() => onDelete(s)}>Delete</button>
            )}
          </li>
        ))}
      </ul>
      {planning && full && <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>A ride scores at most {SEGMENT.PER_RIDE} segments.</p>}
    </div>
  )
}
