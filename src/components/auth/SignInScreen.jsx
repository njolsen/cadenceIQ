import { useState } from 'react'
import { supabase } from '../../services/supabase'
import Logo from '../Logo'

function friendlyError(error) {
  const msg = error?.message ?? ''
  if (/signups not allowed|user not found/i.test(msg)) return 'There is no CadenceIQ account for that email.'
  if (/rate limit|too many|security purposes/i.test(msg)) return 'Too many attempts. Wait a minute and try again.'
  return 'Could not send the link. Check your connection and try again.'
}

// Passwordless sign-in: Supabase emails a one-time link that opens the app signed in.
// shouldCreateUser: false — this screen never creates accounts; accounts are added in Supabase.
export default function SignInScreen() {
  const [email, setEmail]   = useState('')
  const [status, setStatus] = useState('idle') // 'idle' | 'sending' | 'sent' | 'error'
  const [error, setError]   = useState('')
  const valid = /^\S+@\S+\.\S+$/.test(email.trim())

  async function sendLink(e) {
    e.preventDefault()
    if (!valid || status === 'sending') return
    setStatus('sending')
    const { error: err } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    if (err) { setError(friendlyError(err)); setStatus('error') }
    else setStatus('sent')
  }

  return (
    <div className="h-screen flex items-center justify-center px-4" style={{ backgroundColor: 'var(--color-navy, #0A1628)' }}>
      <div className="w-full max-w-sm rounded-2xl p-7" style={{ backgroundColor: 'var(--color-surface, #FFFFFF)', boxShadow: '0 12px 40px rgba(0,0,0,0.35)' }}>
        <Logo size={30} textClass="text-lg" />

        {status === 'sent' ? (
          <div className="mt-6 space-y-3">
            <p className="font-semibold text-base">Check your email</p>
            <p className="text-sm" style={{ color: 'var(--color-text-muted, #637068)' }}>
              We sent a sign-in link to <span className="font-medium" style={{ color: 'var(--color-text, #1A2421)' }}>{email.trim()}</span>.
              Open it on this device to continue. The link works once and expires after an hour.
            </p>
            <button onClick={() => setStatus('idle')} className="text-sm font-medium" style={{ color: 'var(--color-accent-dim, #00A87E)' }}>
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={sendLink} className="mt-6 space-y-3">
            <div>
              <p className="font-semibold text-base">Sign in</p>
              <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted, #637068)' }}>We'll email you a link — no password needed.</p>
            </div>
            <input
              type="email" autoComplete="email" autoFocus
              placeholder="you@example.com"
              value={email} onChange={e => { setEmail(e.target.value); if (status === 'error') setStatus('idle') }}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border, 0.5px solid rgba(15,31,28,0.12))', backgroundColor: 'rgba(15,31,28,0.03)' }}
            />
            {status === 'error' && <p className="text-xs" style={{ color: '#E85555' }}>{error}</p>}
            <button
              type="submit" disabled={!valid || status === 'sending'}
              className="w-full py-2.5 rounded-full text-sm font-semibold transition-opacity"
              style={{ backgroundColor: 'var(--color-navy, #0A1628)', color: '#FFFFFF', opacity: valid && status !== 'sending' ? 1 : 0.45 }}
            >
              {status === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
