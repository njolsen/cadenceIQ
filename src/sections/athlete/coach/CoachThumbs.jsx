import { useEffect, useState } from 'react'
import { useAuth } from '../../../context/AuthContext'
import { feedbackRef } from '../../../lib/coachMemory'
import { loadRatings, rate } from '../../../services/coachMemoryApi'

// Thumbs up / down on something the coach wrote (CIQ-73): a chat answer or the Overview's
// wording. Saved for the coach to read later (coach_feedback); tapping the same thumb again
// takes it back. kind: answer | story | take | review; refKey: the answer's id, the day's date or the week's Monday;
// text: the words rated; onDark: on the navy panels. Hidden when it can't be saved.
export default function CoachThumbs({ kind, refKey, text, onDark = false }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const ref = feedbackRef(kind, refKey)
  const [rating, setRating] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    if (userId && ref) loadRatings(userId).then(r => { if (live) setRating(r[ref] ?? 0) })
    return () => { live = false }
  }, [userId, ref])

  if (!userId || !ref) return null

  async function choose(value) {
    const next = rating === value ? 0 : value
    setBusy(true)
    setFailed(false)
    try {
      await rate(userId, { ref, kind, rating: next || null, text })
      setRating(next)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const idle = onDark ? 'rgb(var(--rgb-white) / 0.55)' : 'var(--color-faint)'
  const on = onDark ? 'var(--color-blue)' : 'var(--color-blue-text)'
  const button = (value, label, glyph) => (
    <button type="button" onClick={() => choose(value)} disabled={busy} aria-pressed={rating === value} aria-label={label} title={label}
      className="w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-50"
      style={{ color: rating === value ? on : idle, backgroundColor: rating === value ? (onDark ? 'rgb(var(--rgb-white) / 0.1)' : 'rgb(var(--rgb-blue) / 0.1)') : 'transparent' }}>
      {glyph}
    </button>
  )
  return (
    <span className="inline-flex items-center gap-0.5">
      {button(1, 'Helpful', <Thumb />)}
      {button(-1, 'Not helpful', <Thumb down />)}
      {failed && <span className="text-[11px] ml-1" style={{ color: onDark ? 'var(--color-bad)' : 'var(--color-bad-text)' }}>Not saved</span>}
    </span>
  )
}

// A thumb drawn in the button's colour (currentColor), so it follows the palette.
function Thumb({ down = false }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" style={down ? { transform: 'rotate(180deg)' } : undefined}>
      <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3z" />
      <path d="M7 10l4-8a2.5 2.5 0 0 1 2.5 2.5V8h5.6a2 2 0 0 1 2 2.3l-1.4 9A2 2 0 0 1 17.7 21H7" />
    </svg>
  )
}
