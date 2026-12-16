import { useState } from 'react'
import { SHORTCUT_FIELDS, SHORTCUT_STEPS, bearer } from '../../lib/appleShortcut'
import { appleHealthUrl } from '../../services/appleHealthApi'

const muted = { color: 'var(--color-text-muted)' }

function Copyable({ label, value }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true) } catch { setCopied(false) }
  }
  return (
    <div className="mt-1.5">
      <p className="text-[11px]" style={muted}>{label}</p>
      <div className="flex items-center gap-2 mt-0.5">
        <code className="flex-1 min-w-0 truncate text-[11px] px-2 py-1 rounded" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.05)' }}>{value}</code>
        <button type="button" onClick={copy} className="btn-ghost text-[11px] px-2 py-1 shrink-0">{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </div>
  )
}

// Setting up the Apple Health Shortcut (CIQ-168), under the Apple Watch row. appleKey: a key
// just made (shown once, then only its hash is kept); onNewKey makes another (the old one stops
// working); onHide closes the key once it's copied.
export default function AppleSetup({ appleKey, connected, onNewKey, onHide }) {
  const [open, setOpen] = useState(false)
  if (!appleKey && !connected) return null
  if (!appleKey && !open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-[11px] font-semibold mt-2" style={{ color: 'var(--color-blue-text)' }}>
        Set up the Shortcut again
      </button>
    )
  }
  return (
    <div className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
      <p className="text-[12px] font-semibold">Send Apple Health from your iPhone</p>
      <ol className="list-decimal pl-4 space-y-1 text-[11px] leading-snug" style={muted}>
        {SHORTCUT_STEPS.map(s => <li key={s}>{s}</li>)}
      </ol>
      <Copyable label="Address" value={appleHealthUrl()} />
      {appleKey ? (
        <>
          <Copyable label="Authorization header (your key: copy it now, it's shown only once)" value={bearer(appleKey)} />
          <p className="text-[11px]" style={muted}>Keep it private: anyone with it can send days to your account. Lost it? Make a new key here.</p>
        </>
      ) : (
        <p className="text-[11px]" style={muted}>
          Your key is shown only when it&apos;s made. <button type="button" onClick={onNewKey} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Make a new key</button> (the old one stops working).
        </p>
      )}
      <table className="w-full text-[11px]">
        <tbody>
          {SHORTCUT_FIELDS.map(f => (
            <tr key={f.field}><td className="pr-3 py-0.5 align-top"><code>{f.field}</code></td><td className="py-0.5" style={muted}>{f.what}</td></tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => { setOpen(false); onHide() }} className="btn-ghost text-[11px] px-2.5 py-1">Done</button>
    </div>
  )
}
