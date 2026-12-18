import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import SignupSettings from './SignupSettings'
import SyncHealth from './SyncHealth'
import AiSpend from './AiSpend'
import StravaCapacity from './StravaCapacity'
import StravaLiveUpdates from './StravaLiveUpdates'
import GarminPushUrls from './GarminPushUrls'
import TesterTier from './TesterTier'
import ViewAsPicker from './ViewAsPicker'
import { isAdmin, loadTesters, inviteTester, removeTester, restoreTester } from '../../services/testersApi'

const pill = {
  blue: { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' },
  bad:  { backgroundColor: 'rgb(var(--rgb-bad) / 0.08)', color: 'var(--color-bad-text)', border: '0.5px solid rgb(var(--rgb-bad) / 0.2)' },
  grey: { backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-icon)', border: '0.5px solid rgb(var(--rgb-ink) / 0.1)' },
}
const btn = 'text-[11px] px-2.5 py-1 rounded-full font-medium shrink-0 disabled:opacity-50'
const day = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

// What helps the owner judge a tester's tier (CIQ-159): counts only, never their data.
const involvement = t => `${t.activeDays ?? 0} day${t.activeDays === 1 ? '' : 's'} opened · ${t.feedback ?? 0} feedback in 30 days`

function statusLine(t) {
  if (t.admin) return 'Owner'
  if (t.removed) return 'Removed · their data is kept'
  if (t.lastSignInAt) return `Joined · last signed in ${day(t.lastSignInAt)}`
  if (t.invitedAt) return `Invited ${day(t.invitedAt)} · hasn't signed in yet`
  return 'Not signed in yet'
}

// Settings card for the owner (CIQ-28): the sign-up switch (CIQ-95), the nightly sync's health
// (CIQ-33), the owner's View as (CIQ-159), the beta's testers with their tier and involvement (CIQ-159),
// invite by email or link, remove / restore. Shown only to admins (app_admins); everyone else never sees it.
export default function TestersCard() {
  const { user } = useAuth()
  const [admin, setAdmin] = useState(false)
  const [state, setState] = useState({ status: 'loading', testers: [], max: 10, error: null })
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(null) // 'send' | 'link' | tester id
  const [note, setNote] = useState(null) // { ok, text } after an invite
  const [link, setLink] = useState(null)
  const [confirm, setConfirm] = useState(null) // tester id waiting for "Remove?"

  useEffect(() => { isAdmin(user?.id).then(setAdmin).catch(() => setAdmin(false)) }, [user?.id])

  const reload = useCallback(() => loadTesters()
    .then(r => setState({ status: 'ready', testers: r.testers, max: r.max, error: null }))
    .catch(err => setState(s => ({ ...s, status: 'error', error: err.message }))), [])
  useEffect(() => { if (admin) reload() }, [admin, reload])

  if (!admin) return null

  async function invite(send) {
    setBusy(send ? 'send' : 'link'); setNote(null); setLink(null)
    try {
      const r = await inviteTester(email, send)
      if (r.link) setLink(r.link)
      const sent = send ? `Invite sent to ${email.trim()}` : 'Copy this link and send it to them: it signs them in once'
      setNote(r.grantFailed
        ? { ok: false, text: `${sent}. Their Base beta grant didn't save: set their tier in the list below` }
        : { ok: true, text: sent })
      setEmail('')
      reload()
    } catch (err) {
      setNote({ ok: false, text: err.message })
    }
    setBusy(null)
  }

  async function setRemoved(t, removed) {
    setBusy(t.id); setNote(null)
    try {
      await (removed ? removeTester : restoreTester)(t.id)
      setConfirm(null)
      await reload()
    } catch (err) {
      setNote({ ok: false, text: err.message })
    }
    setBusy(null)
  }

  const testers = state.testers.filter(t => !t.admin)
  const active = testers.filter(t => !t.removed).length
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Beta testers</p>
        <p className="text-[11px] data-value" style={{ color: 'var(--color-text-muted)' }}>{active} of {state.max}</p>
      </div>
      <p className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
        Riders you invite, or who sign up while it's on below. Each sees only their own data.
      </p>
      <SignupSettings onSaved={reload} />
      <SyncHealth testers={state.testers} />
      <AiSpend />
      <StravaCapacity />
      <StravaLiveUpdates />
      <GarminPushUrls />
      <ViewAsPicker />

      <p className="text-[12px] font-semibold mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>Invite a rider</p>
      <form className="flex gap-2 mt-1.5" onSubmit={e => { e.preventDefault(); if (valid) invite(true) }}>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="rider@example.com" aria-label="Tester's email"
          className="flex-1 min-w-0 text-[12px] px-3 py-1.5 rounded outline-none"
          style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)' }} />
        <button type="submit" disabled={!valid || busy} className={btn} style={pill.blue}>{busy === 'send' ? 'Sending…' : 'Email invite'}</button>
      </form>
      <button type="button" onClick={() => invite(false)} disabled={!valid || busy} className="text-[11px] mt-1.5 underline disabled:opacity-50"
        style={{ color: 'var(--color-blue-text)' }}>
        {busy === 'link' ? 'Making a link…' : 'Or get an invite link to send yourself'}
      </button>

      {note && <p className="text-[11px] mt-2" style={{ color: note.ok ? 'var(--color-good-text)' : 'var(--color-bad-text)' }}>{note.text}</p>}
      {link && (
        <div className="flex gap-2 mt-1.5">
          <input readOnly value={link} onFocus={e => e.target.select()} aria-label="Invite link"
            className="flex-1 min-w-0 text-[11px] px-2 py-1 rounded-lg data-value" style={{ border: 'var(--border)' }} />
          <button type="button" className={btn} style={pill.blue} onClick={() => navigator.clipboard?.writeText(link)}>Copy</button>
        </div>
      )}

      <div className="mt-3 pt-2" style={{ borderTop: 'var(--border)' }}>
        {state.status === 'loading' && <p className="text-[11px] py-1" style={{ color: 'var(--color-text-muted)' }}>Loading testers…</p>}
        {state.status === 'error' && (
          <p className="text-[11px] py-1" style={{ color: 'var(--color-bad-text)' }}>
            {state.error}{' '}
            <button onClick={reload} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
          </p>
        )}
        {state.status === 'ready' && testers.length === 0 && (
          <p className="text-[11px] py-1" style={{ color: 'var(--color-text-muted)' }}>No testers yet.</p>
        )}
        {testers.map(t => (
          <div key={t.id} className="flex items-start gap-2 py-1.5">
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-medium truncate" style={{ color: t.removed ? 'var(--color-faint)' : 'var(--color-text)' }}>{t.name || t.email}</p>
              <p className="text-[10px] truncate" style={{ color: 'var(--color-text-muted)' }}>{t.name ? `${t.email} · ` : ''}{statusLine(t)}</p>
              {!t.removed && <p className="text-[10px] truncate" style={{ color: 'var(--color-text-muted)' }}>{involvement(t)}</p>}
              {!t.removed && <TesterTier key={`${t.grant?.tier}-${t.grant?.endsOn}`} tester={t} onSaved={reload} />}
            </div>
            {t.removed ? (
              <button className={btn} style={pill.blue} disabled={busy === t.id} onClick={() => setRemoved(t, false)}>Restore</button>
            ) : confirm === t.id ? (
              <>
                <button className={btn} style={pill.bad} disabled={busy === t.id} onClick={() => setRemoved(t, true)}>{busy === t.id ? 'Removing…' : 'Remove'}</button>
                <button className={btn} style={pill.grey} onClick={() => setConfirm(null)}>Cancel</button>
              </>
            ) : (
              <button className={btn} style={pill.grey} onClick={() => setConfirm(t.id)}>Remove…</button>
            )}
          </div>
        ))}
        {confirm && (
          <p className="text-[10px] leading-snug pt-1" style={{ color: 'var(--color-text-muted)' }}>
            Removing blocks their sign-in (open sessions end within the hour) and disconnects their apps. Their data stays; Restore lets them back in.
          </p>
        )}
      </div>
    </div>
  )
}
