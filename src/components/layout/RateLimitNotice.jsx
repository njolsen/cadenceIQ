import { useEffect, useState } from 'react'
import { RATE_LIMITED } from '../../services/apiFetch'
import { rateLimitText } from '../../lib/rateLimit'

// A strip under the nav when the server says too many requests (CIQ-135), with how long to
// wait; it goes once the wait is over or the rider closes it.
export default function RateLimitNotice() {
  const [until, setUntil] = useState(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const onLimit = e => {
      const t = Date.now()
      setNow(t)
      setUntil(prev => Math.max(prev ?? 0, t + (e.detail?.retryAfter ?? 60) * 1000))
    }
    window.addEventListener(RATE_LIMITED, onLimit)
    return () => window.removeEventListener(RATE_LIMITED, onLimit)
  }, [])

  useEffect(() => {
    if (!until) return
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= until) setUntil(null)
    }, 1000)
    return () => clearInterval(id)
  }, [until])

  if (!until || now >= until) return null
  return (
    <div role="status" className="px-3 sm:px-6 py-2 flex items-center gap-3 text-sm shrink-0"
      style={{ backgroundColor: 'rgb(var(--rgb-medium) / 0.12)', borderBottom: 'var(--border)' }}>
      <p className="flex-1 min-w-0" style={{ color: 'var(--color-text)' }}>{rateLimitText((until - now) / 1000)}</p>
      <button type="button" className="btn-ghost text-xs" onClick={() => setUntil(null)}>Close</button>
    </div>
  )
}
