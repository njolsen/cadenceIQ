import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { loadCoachStatus } from '../../services/coachApi'
import AllowanceMeter from '../AllowanceMeter'

const muted = { color: 'var(--color-text-muted)' }
const TIER_NAMES = { free: 'Free', base: 'Base', peak: 'Peak' }

// Settings → Your AI allowance (CIQ-160): questions for the coach left this month and AI plans
// left this season, on the rider's plan, from GET /api/coach/status (counts only). Shown with the
// coach off too, so the rider knows what their plan includes before it's switched on.
export default function AiAllowanceCard() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [status, setStatus] = useState(null) // null while loading
  const read = useCallback(() => loadCoachStatus().then(setStatus), [])
  useEffect(() => { if (userId) read() }, [userId, read])
  if (!userId) return null

  const retry = () => { setStatus(null); read() }
  const unread = status && (status.failed || !status.allowance)
  return (
    <section aria-label="Your AI allowance" className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
      <p className="text-sm font-semibold">Your AI allowance</p>
      <p className="text-[11px] mt-0.5" style={muted}>
        {status?.tier ? `On ${TIER_NAMES[status.tier] ?? status.tier}. ` : ''}What the AI coach can still do for you. Everything else in CadenceIQ has no limit.
      </p>
      {status === null ? (
        <p className="text-[12px] mt-3" style={muted}>Loading…</p>
      ) : unread ? (
        <p className="text-[12px] mt-3" style={{ color: 'var(--color-bad-text)' }}>
          Couldn&rsquo;t read your allowance. <button onClick={retry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <AllowanceMeter label="Ask the coach" allowance={status.allowance} tier={status.tier} />
          {status.plans && <AllowanceMeter label="AI plans" allowance={status.plans} tier={status.tier} />}
          {status.reason === 'off' && <p className="text-[11px]" style={muted}>The AI coach isn&rsquo;t switched on yet.</p>}
        </div>
      )}
    </section>
  )
}
