import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import { useAuth } from '../../context/AuthContext'
import { PASSWORD, PASSWORD_MARK, passwordError, saveError, needsPassword } from '../../lib/passwords'
import AuthCard from './AuthCard'
import AuthField from './AuthField'

const muted = { color: 'var(--color-text-muted)' }

// Choosing a password before the app (CIQ-286): once for a new rider or an account from before
// passwords, and again from a reset link. A reset is a change, so it ends every session and the
// rider signs in with the new one (CIQ-287).
export default function SetPasswordScreen() {
  const { user, resetting, signOut, signOutAfterPasswordChange } = useAuth()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat]     = useState('')
  const [busy, setBusy]         = useState(false)
  const [error, setError]       = useState('')

  // A password set on another device isn't in this one's saved session yet: ask Supabase, and
  // refresh the session if it has one, so the rider isn't asked twice.
  useEffect(() => {
    if (resetting) return
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user && !needsPassword(data.user)) supabase.auth.refreshSession()
    })
  }, [resetting])

  async function save(e) {
    e.preventDefault()
    if (busy) return
    const problem = passwordError(password, repeat)
    if (problem) { setError(problem); return }
    setBusy(true); setError('')
    const { error: err } = await supabase.auth.updateUser({ password, data: PASSWORD_MARK })
    if (err) { setError(saveError(err)); setBusy(false); return }
    // A first password keeps the rider signed in: saving it opens the app.
    if (!resetting) return
    try { await signOutAfterPasswordChange() }
    catch { setError("Your password was changed, but we couldn't sign out your devices. Try saving again."); setBusy(false) }
  }

  return (
    <AuthCard>
      <form onSubmit={save} className="mt-6 space-y-3">
        <div>
          <p className="font-semibold text-base">{resetting ? 'Choose a new password' : 'Choose your password'}</p>
          <p className="text-sm mt-0.5" style={muted}>
            {resetting ? 'Every device is signed out, then you sign in with it.' : 'You’ll sign in with your email and this password.'}
            {' '}At least {PASSWORD.MIN} characters.
          </p>
        </div>
        {/* For password managers: which account this password is for. */}
        <input type="email" name="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        <AuthField label="New password" type="password" autoComplete="new-password" autoFocus value={password} onChange={v => { setPassword(v); setError('') }} />
        <AuthField label="Type it again" type="password" autoComplete="new-password" value={repeat} onChange={v => { setRepeat(v); setError('') }} />
        {error && <p role="alert" className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <button type="submit" disabled={busy || !password || !repeat} className="btn-primary w-full justify-center text-center py-2.5" style={{ opacity: busy || !password || !repeat ? 0.45 : 1 }}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
        <button type="button" onClick={() => signOut()} className="text-sm font-medium" style={{ color: 'var(--color-blue-text)' }}>Sign out</button>
      </form>
    </AuthCard>
  )
}
