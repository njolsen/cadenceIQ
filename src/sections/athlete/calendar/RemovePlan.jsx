import { useState } from 'react'
import { planRemoval } from './planProgress'

const muted = { color: 'var(--color-text-muted)' }
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Remove plan in the calendar's plan line (CIQ-213): a confirm that says how many
// upcoming sessions go and that completed ones stay (planRemoval()). onRemove() → true when removed.
export default function RemovePlan({ plan, workouts, activityByDate, today, onRemove }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const { upcoming } = planRemoval({ plan, workouts, activityByDate, today })

  async function remove() {
    setBusy(true)
    const ok = await onRemove()
    if (!ok) { setBusy(false); setConfirming(false) }
  }

  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} className="md:ml-auto text-[12px] font-medium underline shrink-0" style={muted}>
        Remove plan
      </button>
    )
  }
  return (
    <div role="group" aria-label="Remove plan" className="basis-full flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] pt-1">
      <p style={muted}>
        {upcoming ? <>This deletes the plan&apos;s <span className="data-value">{plural(upcoming, 'upcoming session')}</span>.</> : 'This removes the plan.'}
        {' '}Sessions you&apos;ve already done stay on your calendar, and so do workouts you added yourself.
      </p>
      <div className="flex items-center gap-3">
        <button onClick={remove} disabled={busy} className="font-semibold px-2.5 py-1 rounded disabled:opacity-50"
          style={{ color: 'var(--color-bad-text)', border: '1px solid rgb(var(--rgb-bad) / 0.4)' }}>{busy ? 'Removing…' : 'Remove plan'}</button>
        <button onClick={() => setConfirming(false)} disabled={busy} className="underline disabled:opacity-50" style={muted}>Cancel</button>
      </div>
    </div>
  )
}
