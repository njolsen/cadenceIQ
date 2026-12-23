import { useState } from 'react'
import { useProfile } from '../../context/ProfileContext'
import { healthSource, healthKey } from '../../lib/connections'

// With two or more wearables connected, which one counts for health (CIQ-166): the wearable is
// the one source of truth for recovery, HRV, sleep and calories, so days never mix two.
// Saved as profiles.health_source; until it's picked, the first connected one counts.
export default function HealthSourceChoice({ rows }) {
  const { profile, updateProfile } = useProfile()
  const [failed, setFailed] = useState(false)
  const connected = rows.filter(r => r.state === 'connected')
  if (connected.length < 2) return null
  const current = healthSource(rows, profile.healthSource)

  async function pick(key) {
    setFailed(false)
    try { await updateProfile({ healthSource: key }) } catch { setFailed(true) }
  }

  return (
    <fieldset className="mt-2.5 rounded-lg p-3" style={{ border: 'var(--border)' }}>
      <legend className="px-1 text-[12px] font-semibold">Counts for health</legend>
      <p className="text-[11px] mb-2" style={{ color: 'var(--color-text-muted)' }}>
        You have {connected.length} wearables connected. Recovery, HRV, sleep and calories come from one of them, never a mix.
      </p>
      <div className="flex flex-wrap gap-3">
        {connected.map(r => (
          <label key={r.key} className="flex items-center gap-1.5 text-[13px]">
            <input type="radio" name="health-source" checked={current === healthKey(r)} onChange={() => pick(healthKey(r))} />
            {r.name}
          </label>
        ))}
      </div>
      {failed && <p className="text-[11px] mt-1.5" style={{ color: 'var(--color-bad-text)' }}>Couldn&apos;t save your choice. Try again.</p>}
    </fieldset>
  )
}
