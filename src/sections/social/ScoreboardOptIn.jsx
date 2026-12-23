import { useState } from 'react'
import { setOnScoreboard } from '../../services/scoreboardApi'
import { memberKey } from '../../lib/scoreboard'

// Off until the rider turns it on, group by group (CIQ-249).
export default function ScoreboardOptIn({ userId, groups, optedIn, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function change(groupId, on) {
    setBusy(true)
    setError(null)
    try {
      await setOnScoreboard(groupId, userId, on)
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card px-5 py-4 space-y-2">
      <p className="section-title">Show me on the scoreboard</p>
      <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
        Your points from a group’s rides show to that group only while this is on. Your times still show in each ride’s results.
      </p>
      {groups.map(g => (
        <label key={g.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={optedIn.has(memberKey(g.id, userId))} disabled={busy} onChange={e => change(g.id, e.target.checked)} />
          {g.name}
        </label>
      ))}
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
