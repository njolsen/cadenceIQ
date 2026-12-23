import { useState } from 'react'
import { Link } from 'react-router-dom'
import { MailX } from 'lucide-react'
import Logo from '../../components/Logo'
import { DIGEST } from '../../lib/partsDigest'
import { takeToken, unsubscribe } from '../../services/unsubscribeApi'

// /unsubscribe (CIQ-254): public, from the link in the weekly parts email. Opening it changes
// nothing (mail scanners open links); the rider taps Turn it off. The token sits after '#', so it
// never reaches a server log, and is taken out of the address at once.
export default function UnsubscribePage() {
  const [token] = useState(() => takeToken())
  const [state, setState] = useState(token ? 'ask' : 'invalid') // ask | sending | off | invalid | error
  const [error, setError] = useState(null)

  const turnOff = async () => {
    setState('sending'); setError(null)
    try {
      setState((await unsubscribe(token)) ? 'off' : 'invalid')
    } catch (err) {
      setError(err.message); setState('error')
    }
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--color-bg)' }}>
      <header className="px-5 py-4" style={{ backgroundColor: 'var(--color-navy)' }}>
        <div className="max-w-2xl mx-auto"><Link to="/" aria-label="CadenceIQ"><Logo onDark height={24} /></Link></div>
      </header>
      <main className="max-w-md mx-auto px-5 py-10">
        <section className="card p-6 flex flex-col items-start gap-3" aria-label="Weekly parts email">
          <MailX size={22} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
          {state === 'off' ? (
            <>
              <h1 className="text-lg font-semibold">The weekly parts email is off</h1>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                You won’t get it again. Your parts still show in My Garage, and you can turn the email back on in Settings any time.
              </p>
              <Link to={DIGEST.SETTINGS_PATH} className="btn-ghost text-sm">Open Settings</Link>
            </>
          ) : state === 'invalid' ? (
            <>
              <h1 className="text-lg font-semibold">This link doesn’t work any more</h1>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                It has expired, was already used, or the email was turned on or off since it was sent. You can turn the email off in Settings.
              </p>
              <Link to={DIGEST.SETTINGS_PATH} className="btn-primary text-sm">Open Settings</Link>
            </>
          ) : (
            <>
              <h1 className="text-lg font-semibold">Stop the weekly parts email?</h1>
              <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
                You’ll stop getting the email about parts near their limit. Nothing else changes.
              </p>
              {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-pink-text)' }}>{error}</p>}
              <button type="button" className="btn-primary text-sm" onClick={turnOff} disabled={state === 'sending'}>
                {state === 'sending' ? 'Turning it off…' : 'Turn it off'}
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  )
}
