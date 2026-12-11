import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import Logo from '../Logo'
import { DELETED_KEY } from '../../services/accountApi'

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
  // Shown once after a rider deletes their account (CIQ-35).
  const [deleted] = useState(() => sessionStorage.getItem(DELETED_KEY) === '1')
  useEffect(() => { sessionStorage.removeItem(DELETED_KEY) }, [])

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
    <div className="h-screen flex flex-col items-center justify-center gap-4 px-4" style={{ backgroundColor: 'var(--color-navy)' }}>
      <div className="w-full max-w-sm rounded-2xl p-7" style={{ backgroundColor: 'var(--color-surface)', boxShadow: '0 12px 40px rgb(var(--rgb-black) / 0.35)' }}>
        <Logo size={30} textClass="text-lg" />
        {deleted && (
          <p className="mt-5 text-[13px] rounded-xl px-3 py-2.5" style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.1)', color: 'var(--color-good-text)' }}>
            Your account and everything in it were deleted.
          </p>
        )}

        {status === 'sent' ? (
          <div className="mt-6 space-y-3">
            <p className="font-semibold text-base">Check your email</p>
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              We sent a sign-in link to <span className="font-medium" style={{ color: 'var(--color-text)' }}>{email.trim()}</span>.
              Open it on this device to continue. The link works once and expires after an hour.
            </p>
            <button onClick={() => setStatus('idle')} className="text-sm font-medium" style={{ color: 'var(--color-blue-text)' }}>
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={sendLink} className="mt-6 space-y-3">
            <div>
              <p className="font-semibold text-base">Sign in</p>
              <p className="text-sm mt-0.5" style={{ color: 'var(--color-text-muted)' }}>We'll email you a link — no password needed.</p>
            </div>
            <input
              type="email" autoComplete="email" autoFocus
              placeholder="you@example.com"
              value={email} onChange={e => { setEmail(e.target.value); if (status === 'error') setStatus('idle') }}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              style={{ border: 'var(--border, 0.5px solid rgb(var(--rgb-ink) / 0.12))', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
            />
            {status === 'error' && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
            <button
              type="submit" disabled={!valid || status === 'sending'}
              className="w-full py-2.5 rounded-full text-sm font-semibold transition-opacity"
              style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', opacity: valid && status !== 'sending' ? 1 : 0.45 }}
            >
              {status === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        )}
      </div>
      <p className="text-[11px]" style={{ color: 'rgb(var(--rgb-white) / 0.6)' }}>
        <a href="/privacy" className="underline">Privacy policy</a>{' · '}<a href="/terms" className="underline">Terms of use</a>
      </p>
    </div>
  )
}
