import SourceIcon from './SourceIcon'
import { ExternalLink } from 'lucide-react'
import { STRAVA_WAITING } from '../../lib/connections'
import { useState } from 'react'

const muted = { color: 'var(--color-text-muted)' }
const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  bad: { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' },
  good: { backgroundColor: 'rgb(var(--rgb-good) / 0.10)', color: 'var(--color-good-text)', border: '0.5px solid rgb(var(--rgb-good) / 0.25)' },
}

// One source in the Connections list (CIQ-94). row: from connectionRows(); manage: Settings
// (Disconnect, Sync now, the longer note) rather than the first-sign-in step. A full source
// (Strava at its athlete limit, CIQ-140) shows what to use instead and Tell me when it opens.
// children: more under the row (the Apple Health Shortcut's setup, CIQ-168).
export default function ConnectionRow({ row, error, manage, onConnect, onDisconnect, onNotify, onSync, syncing, children = null }) {
  const [confirming, setConfirming] = useState(false)
  const connected = row.state === 'connected'

  async function disconnect() {
    if (await onDisconnect(row.key)) setConfirming(false)
  }

  return (
    <li className="rounded-lg p-4" style={{ border: 'var(--border)', backgroundColor: connected ? 'rgb(var(--rgb-blue) / 0.03)' : 'var(--color-surface)' }}>
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded flex items-center justify-center shrink-0" aria-hidden="true"
          style={{ backgroundColor: connected ? 'rgb(var(--rgb-blue) / 0.10)' : 'rgb(var(--rgb-ink) / 0.05)', color: connected ? 'var(--color-blue-text)' : 'var(--color-icon)' }}>
          <SourceIcon name={row.icon} />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">{row.name}</p>
          <p className="text-[12px] leading-snug" style={muted}>{row.brings}</p>
          <p className="text-[11px] mt-1 leading-snug" style={{ color: connected ? 'var(--color-good-text)' : 'var(--color-text-muted)' }}>{row.line}</p>
          {row.account && (connected || manage) && (
            <a href={row.account.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] mt-1 underline" style={{ color: 'var(--color-blue-text)' }}>
              {row.account.label}<ExternalLink size={11} aria-hidden="true" />
            </a>
          )}
        </div>
        {(row.canConnect || (row.reconnect && onConnect)) && (
          <button onClick={() => onConnect(row.connectKey ?? row.key)} className="min-h-[36px] text-[12px] px-3 rounded font-semibold shrink-0" style={pill.blue}>{row.reconnect ? 'Reconnect' : 'Connect'}</button>
        )}
        {connected && row.canDisconnect && manage && (
          <button onClick={() => setConfirming(v => !v)} className="min-h-[36px] text-[12px] px-3 rounded font-medium shrink-0" style={pill.bad}>
            {confirming ? 'Cancel' : 'Disconnect'}
          </button>
        )}
        {connected && !manage && <span className="text-[11px] px-2.5 py-1 rounded font-semibold shrink-0" style={pill.good}>Connected</span>}
      </div>

      {row.hint && <p className="text-[11px] mt-2 leading-snug" style={muted}>{row.hint}</p>}
      {row.state === 'full' && (
        <div className="mt-2.5 pt-2.5 flex flex-wrap items-center justify-between gap-2" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] leading-snug flex-1 min-w-[200px]" style={muted}>{row.instead}</p>
          {row.waiting
            ? <span className="text-[11px] shrink-0" style={muted}>{STRAVA_WAITING}</span>
            : onNotify && <button onClick={() => onNotify(row.key)} className="min-h-[32px] text-[11px] px-2.5 rounded font-medium shrink-0" style={pill.blue}>Tell me when it opens</button>}
        </div>
      )}
      {connected && row.alert && (
        <p role="alert" className="text-[11px] mt-2 px-2.5 py-1.5 rounded-lg" style={{ color: 'var(--color-bad-text)', backgroundColor: 'rgb(var(--rgb-bad) / 0.08)' }}>{row.alert}</p>
      )}
      {connected && row.detail && (
        <div className="flex items-center justify-between gap-3 mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] data-value" style={muted}>{row.detail}</p>
          {manage && onSync && (
            <button onClick={onSync} disabled={syncing} className="text-[11px] px-2.5 py-1 rounded font-medium shrink-0" style={{ ...pill.blue, opacity: syncing ? 0.5 : 1 }}>
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
        </div>
      )}

      {children}

      {error && <p className="text-xs rounded-xl px-3 py-2 mt-3" style={{ backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)' }}>{error}</p>}

      {confirming && (
        <div className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
          <p className="text-[11px] leading-snug" style={muted}>{row.leaving}</p>
          <button onClick={disconnect} className="text-[11px] px-2.5 py-1 rounded font-medium" style={pill.bad}>Yes, disconnect</button>
        </div>
      )}

      {manage && row.note && <p className="text-[11px] mt-2.5 leading-snug" style={muted}>{row.note}</p>}
    </li>
  )
}
