import { useEffect, useState } from 'react'
import { getWhoopStatus, connectWhoop, disconnectWhoop } from '../../services/whoopApi'

const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  bad:  { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' },
}

function fmtWhen(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Settings card: whether Whoop is really connected (GET /api/whoop/status), with Connect / Disconnect.
export default function WhoopCard() {
  const [status, setStatus] = useState(undefined) // undefined = checking, null = server unreachable
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(null)
  const connected = Boolean(status?.connected)

  useEffect(() => { getWhoopStatus().then(setStatus).catch(() => setStatus(null)) }, [])

  function connect() {
    setError(null)
    connectWhoop().catch(err => setError(err.message))
  }

  async function doDisconnect() {
    setError(null)
    try {
      await disconnectWhoop()
      setStatus(s => ({ ...s, connected: false, name: null, connectedAt: null }))
      setConfirming(false)
    } catch (err) {
      setError(err.message)
    }
  }

  let line
  if (status === undefined) line = 'Checking…'
  else if (status === null) line = "Can't reach the CadenceIQ server"
  else if (connected) line = `Connected as ${status.name}${status.connectedAt ? ` · since ${fmtWhen(status.connectedAt)}` : ''}`
  else if (status.configured === false) line = 'Not set up: add WHOOP_CLIENT_ID and WHOOP_CLIENT_SECRET to .env'
  else line = 'Not connected'

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)' }}>
          💚
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Whoop</p>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>{line}</p>
        </div>
        {connected ? (
          <button onClick={() => setConfirming(v => !v)}
            className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-opacity hover:opacity-70"
            style={pill.bad}>
            {confirming ? 'Cancel' : 'Disconnect'}
          </button>
        ) : status?.configured ? (
          <button onClick={connect}
            className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 transition-colors"
            style={pill.blue}>
            Connect
          </button>
        ) : null}
      </div>

      {error && (
        <p className="text-xs rounded-xl px-3 py-2 mt-3"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>
          {error}
        </p>
      )}

      {confirming && (
        <div className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
            CadenceIQ stops reading Whoop. Recovery days already saved stay.
          </p>
          <button onClick={doDisconnect} className="text-[11px] px-2.5 py-1 rounded-full font-medium" style={pill.bad}>
            Yes, disconnect
          </button>
        </div>
      )}
    </div>
  )
}
