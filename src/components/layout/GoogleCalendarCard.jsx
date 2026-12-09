import { useEffect, useState } from 'react'
import { getGoogleStatus, connectGoogle, disconnectGoogle } from '../../services/googleCalendarApi'

const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  bad:  { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' },
}
const muted = { color: 'var(--color-text-muted)' }

// Settings card: connect / disconnect Google Calendar (read only, CIQ-20).
export default function GoogleCalendarCard() {
  const [status, setStatus] = useState(undefined) // undefined = checking, null = server unreachable
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    getGoogleStatus().then(setStatus).catch(() => setStatus(null))
  }, [])

  const connected = Boolean(status?.connected)
  let line
  if (status === undefined) line = 'Checking…'
  else if (status === null) line = "Can't reach the CadenceIQ server"
  else if (connected) line = `Connected: ${status.name}`
  else if (!status.configured) line = 'Not set up: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env'
  else line = 'Not connected'

  async function connect() {
    setError(null)
    try { await connectGoogle() } catch (err) { setError(err.message) }
  }
  async function disconnect() {
    setError(null)
    try {
      await disconnectGoogle()
      setStatus(s => ({ ...s, connected: false }))
      setConfirming(false)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)' }}>📅</div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Google Calendar</p>
          <p className="text-[11px] leading-snug truncate" style={muted}>{line}</p>
        </div>
        {connected ? (
          <button onClick={() => setConfirming(v => !v)} className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-opacity hover:opacity-70" style={pill.bad}>
            {confirming ? 'Cancel' : 'Disconnect'}
          </button>
        ) : status?.configured ? (
          <button onClick={connect} className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0" style={pill.blue}>Connect</button>
        ) : null}
      </div>
      {confirming && (
        <div className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] leading-snug" style={muted}>
            CadenceIQ stops reading your calendar and gives up its access. Blocks already on today's schedule stay until you remove them.
          </p>
          <button onClick={disconnect} className="text-[11px] px-2.5 py-1 rounded-full font-medium" style={pill.bad}>Yes, disconnect</button>
        </div>
      )}
      {error && <p className="text-xs mt-2" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      <p className="text-[11px] mt-2.5 leading-snug" style={muted}>
        Read only. Today's meetings and events become blocks in Plan my day, so your free time is worked out for you;
        edit or remove any of them. All-day events, declined invites and events marked free are left out. CadenceIQ never changes your calendar.
      </p>
    </div>
  )
}
