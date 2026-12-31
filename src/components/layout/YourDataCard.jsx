import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { exportMyData } from '../../services/exportApi'
import { deleteAccount } from '../../services/accountApi'
import { useAdmin } from '../../hooks/useAdmin'

const CONFIRM_WORD = 'DELETE'

// Settings → Your data (CIQ-35): download everything as a .zip, or delete the account and
// everything in it. Signed in only (local-only mode keeps its data in this browser).
// framed: Settings draws it in its own box with a title; the account page (CIQ-314) puts the
// body inside a panel that has the shared header.
export default function YourDataCard({ framed = true }) {
  const { user, signOut } = useAuth()
  const userId = user?.id ?? null
  const admin = useAdmin()
  const [exp, setExp] = useState({ status: 'idle', progress: null, result: null, error: null })
  const [del, setDel] = useState({ open: false, typed: '', status: 'idle', error: null })

  if (!userId) return null

  async function download() {
    setExp({ status: 'working', progress: null, result: null, error: null })
    try {
      const result = await exportMyData(userId, (done, total) => setExp(s => ({ ...s, progress: { done, total } })))
      setExp({ status: 'done', progress: null, result, error: null })
    } catch (err) {
      setExp({ status: 'error', progress: null, result: null, error: err.message })
    }
  }

  async function remove() {
    setDel(d => ({ ...d, status: 'working', error: null }))
    try {
      await deleteAccount(userId)
      await Promise.resolve(signOut()).catch(() => {}) // the session went with the account
    } catch (err) {
      setDel(d => ({ ...d, status: 'idle', error: err.message }))
    }
  }

  const muted = { color: 'var(--color-text-muted)' }
  return (
    <div className={framed ? 'rounded-xl p-4' : ''} style={framed ? { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' } : undefined}>
      {framed && <p className="text-sm font-semibold m-0">Your data</p>}
      <p className={`text-[13px] m-0 ${framed ? 'mt-0.5' : ''}`} style={muted}>Everything CadenceIQ keeps about you: profile, rides, days, plans, garage, photos and files.</p>

      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button onClick={download} disabled={exp.status === 'working'} className="btn-primary text-[13px] whitespace-nowrap shrink-0 disabled:opacity-60">
          {exp.status === 'working' ? 'Preparing…' : 'Download my data'}
        </button>
        <p className="text-[13px] m-0" style={exp.status === 'error' ? { color: 'var(--color-bad-text)' } : muted}>
          {exp.status === 'working' && (exp.progress ? `Collecting ${exp.progress.done} of ${exp.progress.total}…` : 'Collecting…')}
          {exp.status === 'done' && <>Downloaded: <span className="data-value">{exp.result.rows.toLocaleString()}</span> rows, <span className="data-value">{exp.result.files}</span> file{exp.result.files === 1 ? '' : 's'} (.zip with JSON and CSV)</>}
          {exp.status === 'error' && `${exp.error}. Try again`}
          {exp.status === 'idle' && 'A .zip with JSON, a spreadsheet per table, and your files'}
        </p>
      </div>

      <div className="mt-4 pt-3" style={{ borderTop: 'var(--border)' }}>
        {admin ? (
          <p className="text-[13px] m-0" style={muted}>You run this beta, so your account can&apos;t be deleted from the app.</p>
        ) : !del.open ? (
          <button onClick={() => setDel({ open: true, typed: '', status: 'idle', error: null })} className="text-[13px] font-medium underline" style={{ color: 'var(--color-text-muted)' }}>
            Delete my account…
          </button>
        ) : (
          <div>
            <p className="text-[13px] font-semibold m-0" style={{ color: 'var(--color-bad-text)' }}>Delete your account and everything in it?</p>
            <p className="text-[13px] mt-1 mb-0 leading-relaxed" style={muted}>
              Your rides, days, plans, garage, photos, files and feedback are deleted, and Strava, Whoop and Google
              Calendar are disconnected. This can&apos;t be undone: download your data first if you want a copy.
            </p>
            <label className="block text-[13px] mt-2" style={muted}>
              Type <span className="data-value font-semibold" style={{ color: 'var(--color-text)' }}>{CONFIRM_WORD}</span> to confirm
              <input value={del.typed} onChange={e => setDel(d => ({ ...d, typed: e.target.value }))} aria-label="Type DELETE to confirm"
                className="block mt-1 w-40 text-[14px] px-3 py-1.5 rounded-full outline-none data-value" style={{ border: 'var(--border)' }} />
            </label>
            {del.error && <p className="text-[13px] mt-2" style={{ color: 'var(--color-bad-text)' }}>{del.error}</p>}
            <div className="flex gap-2 mt-3">
              <button onClick={() => setDel(d => ({ ...d, open: false }))} disabled={del.status === 'working'} className="btn-ghost text-[13px]">Cancel</button>
              <button onClick={remove} disabled={del.typed.trim() !== CONFIRM_WORD || del.status === 'working'}
                className="text-[13px] font-semibold px-4 py-1.5 rounded-full disabled:opacity-40"
                style={{ backgroundColor: 'var(--color-bad-deep)', color: 'var(--color-white)' }}>
                {del.status === 'working' ? 'Deleting…' : 'Delete my account'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
