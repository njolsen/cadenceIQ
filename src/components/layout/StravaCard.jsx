import { useState } from 'react'
import { useStrava } from '../../context/StravaContext'

const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  bad:  { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' },
}

function fmtWhen(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Settings card: connect / disconnect Strava, and how much ride history is saved.
export default function StravaCard() {
  const { status, sync, connect, disconnect, runSync, canSave } = useStrava()
  const [confirming, setConfirming] = useState(false)
  const [disconnectError, setDisconnectError] = useState(null)
  const connected = Boolean(status?.connected)
  const syncing = sync.state === 'syncing'

  async function doDisconnect() {
    setDisconnectError(null)
    try {
      await disconnect()
      setConfirming(false)
    } catch (err) {
      setDisconnectError(err.message)
    }
  }

  let line
  if (status === undefined) line = 'Checking…'
  else if (status === null) line = "Can't reach the CadenceIQ server"
  else if (connected) line = `Connected as ${status.name}`
  else if (!status.configured) line = 'Not set up: add STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET to .env'
  else line = 'Not connected'

  let history = null
  if (connected && canSave) {
    if (syncing) history = sync.summary?.count ? `Syncing… ${sync.summary.count} rides saved so far` : 'Importing the last 2 years of rides…'
    else if (sync.summary?.count) history = `${sync.summary.count} activities saved · newest ${fmtWhen(sync.summary.newest)}`
    else if (sync.summary) history = 'No activities saved yet'
  } else if (connected) {
    history = 'Rides show on the calendar. Sign in to save your history.'
  }

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)' }}>
          🔗
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Strava</p>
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

      {history && (
        <div className="flex items-center justify-between gap-3 mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] data-value" style={{ color: 'var(--color-text-muted)' }}>{history}</p>
          {canSave && (
            <button onClick={runSync} disabled={syncing}
              className="text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0"
              style={{ ...pill.blue, opacity: syncing ? 0.5 : 1 }}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
        </div>
      )}

      {sync.state === 'error' && sync.message && (
        <p className="text-xs rounded-xl px-3 py-2 mt-3"
          style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>
          {sync.message}
        </p>
      )}

      {confirming && (
        <div className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>
            CadenceIQ stops reading Strava and gives up its access there. Rides already saved stay.
          </p>
          {disconnectError && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{disconnectError}</p>}
          <button onClick={doDisconnect} className="text-[11px] px-2.5 py-1 rounded-full font-medium" style={pill.bad}>
            Yes, disconnect
          </button>
        </div>
      )}

      <p className="text-[11px] mt-2.5 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
        Garmin and Zwift both upload to Strava, so one connection brings in every ride.
        A ride also read from Zwift or Garmin counts once.
      </p>
    </div>
  )
}
