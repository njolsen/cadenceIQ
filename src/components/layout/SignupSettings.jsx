import { useEffect, useState } from 'react'
import { loadSignupSettings, saveSignupSettings } from '../../services/testersApi'

const MODES = [
  { key: 'waitlist', label: 'Waitlist', help: 'The landing page takes waitlist emails. Riders join only by invite.' },
  { key: 'capped', label: 'Capped', help: 'Anyone can create an account until the limit is reached, then the waitlist again.' },
  { key: 'open', label: 'Open', help: 'Anyone can create an account. The limit still applies to invites.' },
]
const small = { color: 'var(--color-text-muted)' }

// The owner's sign-up switch (CIQ-95), in the Beta testers card: waitlist, capped or open, and
// the limit on riders, which invites share. Sign-up also needs the captcha keys on the server
// and the site; without them it stays waitlist whatever is chosen here, and this says so.
// onSaved: the limit may have changed, so the testers list reloads.
export default function SignupSettings({ onSaved }) {
  const [saved, setSaved] = useState(null) // { mode, maxRiders, riders, captcha }
  const [mode, setMode] = useState('waitlist')
  const [limit, setLimit] = useState('10')
  const [status, setStatus] = useState('loading') // loading | ready | saving | error
  const [note, setNote] = useState(null)

  useEffect(() => {
    loadSignupSettings()
      .then(s => { setSaved(s); setMode(s.mode); setLimit(String(s.maxRiders)); setStatus('ready') })
      .catch(err => { setNote({ ok: false, text: err.message }); setStatus('error') })
  }, [])

  if (status === 'loading') return <p className="text-[11px] mt-3" style={small}>Loading the sign-up setting…</p>
  if (!saved) return <p className="text-[11px] mt-3" style={{ color: 'var(--color-bad-text)' }}>{note?.text}</p>

  const max = Number(limit)
  const validLimit = Number.isInteger(max) && max >= 1 && max <= 10000
  const dirty = mode !== saved.mode || max !== saved.maxRiders
  const help = MODES.find(m => m.key === mode).help

  async function save() {
    setStatus('saving'); setNote(null)
    try {
      const s = await saveSignupSettings(mode, max)
      setSaved(prev => ({ ...prev, ...s }))
      setNote({ ok: true, text: 'Saved' })
      onSaved()
    } catch (err) {
      setNote({ ok: false, text: err.message })
    }
    setStatus('ready')
  }

  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
      <p className="text-[12px] font-semibold">Sign-up from the landing page</p>
      <div role="radiogroup" aria-label="Sign-up" className="flex gap-1.5 mt-1.5">
        {MODES.map(m => (
          <button key={m.key} type="button" role="radio" aria-checked={mode === m.key} onClick={() => { setMode(m.key); setNote(null) }}
            className="text-[11px] px-2.5 py-1 rounded-full font-medium"
            style={mode === m.key
              ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', border: '0.5px solid var(--color-navy)' }
              : { color: 'var(--color-icon)', border: 'var(--border)' }}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-[11px] leading-snug mt-1.5" style={small}>{help}</p>
      <label className="flex items-center gap-2 mt-2 text-[11px]" style={small}>
        Limit on riders (invites and sign-ups)
        <input type="number" min="1" max="10000" value={limit} onChange={e => { setLimit(e.target.value); setNote(null) }}
          className="w-16 text-[12px] px-2 py-0.5 rounded-lg data-value" style={{ border: 'var(--border)', color: 'var(--color-text)' }} />
        <span className="data-value">{saved.riders} now</span>
      </label>
      {mode !== 'waitlist' && !saved.captcha && (
        <p className="text-[11px] leading-snug mt-2" style={{ color: 'var(--color-medium-text)' }}>
          Sign-up stays closed until the robot check is set up: TURNSTILE_SECRET_KEY on the server and VITE_TURNSTILE_SITE_KEY for the site (docs/deploy.md).
        </p>
      )}
      <div className="flex items-center gap-2 mt-2">
        <button type="button" onClick={save} disabled={!dirty || !validLimit || status === 'saving'}
          className="text-[11px] px-2.5 py-1 rounded-full font-medium disabled:opacity-50"
          style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }}>
          {status === 'saving' ? 'Saving…' : 'Save'}
        </button>
        {!validLimit && <span className="text-[11px]" style={{ color: 'var(--color-bad-text)' }}>A whole number from 1 to 10,000</span>}
        {note && <span className="text-[11px]" style={{ color: note.ok ? 'var(--color-good-text)' : 'var(--color-bad-text)' }}>{note.text}</span>}
      </div>
    </div>
  )
}
