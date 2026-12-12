import { useEffect, useState } from 'react'
import { loadSyncHealth } from '../../services/testersApi'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }
const when = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const PROVIDER = { strava: 'Strava', whoop: 'Whoop' }

// The owner's view of the nightly sync (CIQ-33), in the Beta testers card: when it last ran,
// a warning when it has stopped, and every rider whose sync failed two runs or more in a row.
// testers: the card's list, to name riders by name or email.
export default function SyncHealth({ testers }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    loadSyncHealth()
      .then(data => { if (current) setState({ status: 'ready', data, error: null }) })
      .catch(err => { if (current) setState({ status: 'error', data: null, error: err.message }) })
    return () => { current = false }
  }, [])

  const who = id => { const t = testers.find(x => x.id === id); return t ? t.name || t.email : 'A rider no longer listed' }
  const d = state.data

  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }} aria-label="Nightly sync">
      <p className="text-[12px] font-semibold">Nightly sync</p>
      {state.status === 'loading' && <p className="text-[11px] mt-0.5" style={muted}>Checking…</p>}
      {state.status === 'error' && <p className="text-[11px] mt-0.5" style={bad}>{state.error}</p>}
      {d && (
        <>
          <p className="text-[11px] mt-0.5" style={d.stale ? bad : muted}>
            {!d.lastRunAt
              ? 'Has not run yet (it runs once a rider connects Strava or Whoop).'
              : d.stale
                ? <>Hasn&apos;t run since {when(d.lastRunAt)}. Check GitHub → Actions → Nightly sync: GitHub turns scheduled runs off after 60 days without a push.</>
                : <>Last ran {when(d.lastRunAt)} · <span className="data-value">{d.connections}</span> connection{d.connections === 1 ? '' : 's'}{d.failing.length ? '' : ', all syncing'}</>}
          </p>
          {d.failing.map(f => (
            <p key={`${f.userId}|${f.provider}`} className="text-[11px] mt-1 leading-snug" style={bad}>
              {who(f.userId)}: {PROVIDER[f.provider] ?? f.provider} failed <span className="data-value">{f.nights}</span> runs in a row
              {f.lastOkAt ? `, last good ${when(f.lastOkAt)}` : ', never synced'}
              {f.lastError && <span style={muted}> · {f.lastError}</span>}
            </p>
          ))}
        </>
      )}
    </div>
  )
}
