import { useState } from 'react'
import { supabase } from '../../services/supabase'
import { useAuth } from '../../context/AuthContext'
import { PASSWORD, PASSWORD_MARK, passwordError, saveError, signInError } from '../../lib/passwords'
import AuthField from '../auth/AuthField'

const muted = { color: 'var(--color-text-muted)' }

// Settings → Password (CIQ-287): the current password, then the new one. Saving signs every
// device out, this one too.
export default function PasswordCard({ ref }) {
  const { user, signOutAfterPasswordChange } = useAuth()
  const [open, setOpen]       = useState(false)
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat]   = useState('')
  const [busy, setBusy]       = useState(false)
  const [error, setError]     = useState('')
  const [changed, setChanged] = useState(false) // saved, but the sign-out still has to happen
  const ready = changed || (current && password && repeat)

  async function save(e) {
    e.preventDefault()
    if (busy || !ready) return
    setBusy(true); setError('')
    if (!changed) {
      const problem = passwordError(password, repeat)
      if (problem) { setError(problem); setBusy(false); return }
      const { error: wrong } = await supabase.auth.signInWithPassword({ email: user.email, password: current })
      if (wrong) { setError(/invalid login/i.test(wrong.message) ? 'Your current password is wrong.' : signInError(wrong)); setBusy(false); return }
      const { error: err } = await supabase.auth.updateUser({ password, data: PASSWORD_MARK })
      if (err) { setError(saveError(err)); setBusy(false); return }
      setChanged(true)
    }
    try { await signOutAfterPasswordChange() }
    catch { setError("Your password was changed, but we couldn't sign out your devices. Try again."); setBusy(false) }
  }

  return (
    <section ref={ref} aria-label="Password" className="rounded-2xl p-4 scroll-mt-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Password</p>
          <p className="text-[11px] mt-0.5" style={muted}>Changing it signs you out on every device.</p>
        </div>
        {!open && <button onClick={() => setOpen(true)} className="btn-ghost text-[13px] shrink-0">Change password</button>}
      </div>
      {open && (
        <form onSubmit={save} className="mt-3 space-y-2.5">
          <input type="email" name="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
          <AuthField label="Current password" type="password" autoComplete="current-password" autoFocus value={current} onChange={v => { setCurrent(v); setError('') }} />
          <AuthField label={`New password (${PASSWORD.MIN}+ characters)`} type="password" autoComplete="new-password" value={password} onChange={v => { setPassword(v); setError('') }} />
          <AuthField label="Type it again" type="password" autoComplete="new-password" value={repeat} onChange={v => { setRepeat(v); setError('') }} />
          {error && <p role="alert" className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
          <button type="submit" disabled={busy || !ready} className="btn-primary text-[13px]" style={{ opacity: busy || !ready ? 0.45 : 1 }}>
            {busy ? 'Saving…' : changed ? 'Sign out everywhere' : 'Save new password'}
          </button>
        </form>
      )}
    </section>
  )
}
