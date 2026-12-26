import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import { DELETED_KEY } from '../../services/accountApi'
import { PASSWORD_CHANGED_KEY, signInError, linkError } from '../../lib/passwords'
import AuthCard from './AuthCard'
import AuthField from './AuthField'
import { NATIVE, webOrigin } from '../../lib/native'

const muted = { color: 'var(--color-text-muted)' }
const blue = { color: 'var(--color-blue-text)' }

const NOTICES = {
  [DELETED_KEY]: 'Your account and everything in it were deleted.',
  [PASSWORD_CHANGED_KEY]: 'Password changed. Sign in with your new one.',
}

// Email and password (CIQ-286), with an emailed one-time link as the backup and a reset link for
// a forgotten password. This screen never creates accounts (shouldCreateUser: false).
export default function SignInScreen() {
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode]         = useState('password') // 'password' | 'link' | 'reset'
  const [status, setStatus]     = useState('idle')     // 'idle' | 'busy' | 'sent'
  const [error, setError]       = useState('')
  // Shown once after a rider deletes their account or changes their password.
  const [notice] = useState(() => Object.keys(NOTICES).find(k => sessionStorage.getItem(k) === '1'))
  useEffect(() => { Object.keys(NOTICES).forEach(k => sessionStorage.removeItem(k)) }, [])

  const address = email.trim()
  const valid = /^\S+@\S+\.\S+$/.test(address) && (mode !== 'password' || password.length > 0)

  function change(next) { setMode(next); setStatus('idle'); setError('') }

  async function send() {
    if (mode === 'password') {
      const { error: err } = await supabase.auth.signInWithPassword({ email: address, password })
      if (err) throw new Error(signInError(err))
    } else if (mode === 'link') {
      const { error: err } = await supabase.auth.signInWithOtp({
        email: address,
        options: { shouldCreateUser: false, emailRedirectTo: webOrigin() },
      })
      if (err) throw new Error(linkError(err))
    } else {
      const { error: err } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${webOrigin()}/athlete` })
      if (err) throw new Error(linkError(err))
    }
  }

  async function submit(e) {
    e.preventDefault()
    if (!valid || status === 'busy') return
    setStatus('busy'); setError('')
    try {
      await send()
      if (mode !== 'password') setStatus('sent') // a password sign-in replaces this screen
    } catch (err) {
      setError(err.message); setStatus('idle')
    }
  }

  const title = { password: 'Sign in', link: 'Email me a sign-in link', reset: 'Reset your password' }[mode]
  const action = { password: 'Sign in', link: 'Send link', reset: 'Send reset link' }[mode]

  return (
    <AuthCard>
      {notice && (
        <p className="mt-5 text-[13px] rounded-xl px-3 py-2.5" style={{ backgroundColor: 'rgb(var(--rgb-good) / 0.1)', color: 'var(--color-good-text)' }}>
          {NOTICES[notice]}
        </p>
      )}

      {status === 'sent' ? (
        <div className="mt-6 space-y-3">
          <p className="font-semibold text-base">Check your email</p>
          <p className="text-sm" style={muted}>
            {mode === 'reset' ? 'If there is an account for ' : 'We sent a sign-in link to '}
            <span className="font-medium" style={{ color: 'var(--color-text)' }}>{address}</span>
            {mode === 'reset' ? ', we sent it a link to choose a new password.' : '.'}
            {' '}Open it on this device to continue. The link works once and expires after an hour.
          </p>
          <button onClick={() => change('password')} className="text-sm font-medium" style={blue}>Back to sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          <p className="font-semibold text-base">{title}</p>
          <AuthField label="Email" type="email" name="email" autoComplete="username" autoFocus placeholder="you@example.com" value={email} onChange={v => { setEmail(v); setError('') }} />
          {mode === 'password' && (
            <AuthField label="Password" type="password" name="password" autoComplete="current-password" value={password} onChange={v => { setPassword(v); setError('') }} />
          )}
          {error && <p role="alert" className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
          <button
            type="submit" disabled={!valid || status === 'busy'}
            className="btn-primary w-full justify-center text-center py-2.5"
            style={{ opacity: valid && status !== 'busy' ? 1 : 0.45 }}
          >
            {status === 'busy' ? 'Just a moment…' : action}
          </button>
          <div className="flex flex-wrap justify-between gap-2 text-sm font-medium" style={blue}>
            {mode === 'password' ? (
              <>
                <button type="button" onClick={() => change('reset')}>Forgot password?</button>
                {/* A link would open the site, not the app, so the app signs in with a password only. */}
                {!NATIVE && <button type="button" onClick={() => change('link')}>Email me a link instead</button>}
              </>
            ) : (
              <button type="button" onClick={() => change('password')}>Back to sign in</button>
            )}
          </div>
        </form>
      )}
    </AuthCard>
  )
}
