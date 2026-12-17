import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { isAdmin, loadTesters } from '../../services/testersApi'
import { loadFeedback, setFeedbackStatus } from '../../services/feedbackApi'

const when = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-icon)', border: '0.5px solid rgb(var(--rgb-ink) / 0.1)' }

// Settings card for the owner (CIQ-31): testers' feedback, newest first, with the screen
// picture and where it was sent from; Mark done keeps the list to what's still open.
// Admins only (app_admins). The same rows are what Claude reads in the weekly review.
export default function FeedbackInbox() {
  const { user } = useAuth()
  const [admin, setAdmin] = useState(false)
  const [state, setState] = useState({ status: 'loading', items: [], names: {}, error: null })
  const [showDone, setShowDone] = useState(false)

  useEffect(() => { isAdmin(user?.id).then(setAdmin).catch(() => setAdmin(false)) }, [user?.id])

  const reload = useCallback(async () => {
    try {
      const [items, testers] = await Promise.all([loadFeedback(), loadTesters().catch(() => ({ testers: [] }))])
      const names = Object.fromEntries(testers.testers.map(t => [t.id, t.name || t.email]))
      setState({ status: 'ready', items, names, error: null })
    } catch (err) {
      setState(s => ({ ...s, status: 'error', error: err.message }))
    }
  }, [])
  useEffect(() => { if (admin) reload() }, [admin, reload])

  if (!admin) return null

  async function mark(item, status) {
    try {
      await setFeedbackStatus(item.id, status)
      setState(s => ({ ...s, items: s.items.map(f => (f.id === item.id ? { ...f, status } : f)) }))
    } catch (err) {
      setState(s => ({ ...s, error: err.message }))
    }
  }

  const open = state.items.filter(f => f.status !== 'done')
  const shown = showDone ? state.items : open

  return (
    <div className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.03)' }}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">Feedback</p>
        <p className="text-[11px] data-value" style={{ color: 'var(--color-text-muted)' }}>{open.length} open</p>
      </div>
      {state.status === 'loading' && <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Loading feedback…</p>}
      {state.status === 'error' && (
        <p className="text-[11px] mt-2" style={{ color: 'var(--color-bad-text)' }}>
          {state.error}{' '}<button onClick={reload} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
        </p>
      )}
      {state.status === 'ready' && shown.length === 0 && (
        <p className="text-[11px] mt-2" style={{ color: 'var(--color-text-muted)' }}>{open.length === 0 && state.items.length ? 'All caught up.' : 'No feedback yet.'}</p>
      )}
      <div className="mt-2 flex flex-col gap-2">
        {shown.map(f => (
          <div key={f.id} className="rounded-xl p-2.5" style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', opacity: f.status === 'done' ? 0.55 : 1 }}>
            <div className="flex gap-2.5">
              {f.screenshotUrl && (
                <a href={f.screenshotUrl} target="_blank" rel="noreferrer" className="shrink-0">
                  <img src={f.screenshotUrl} alt="Their screen" className="w-16 h-11 object-cover object-top rounded" style={{ border: 'var(--border)' }} />
                </a>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[12px] whitespace-pre-wrap break-words">{f.note}</p>
                <p className="text-[10px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
                  {state.names[f.user_id] ?? 'A rider'} · {when(f.created_at)} · {f.page || '/'} · {f.viewport}{f.app_version ? ` · ${f.app_version}` : ''}{f.tier ? ` · ${f.tier[0].toUpperCase()}${f.tier.slice(1)}` : ''}
                </p>
              </div>
            </div>
            <div className="flex justify-end mt-1.5">
              <button onClick={() => mark(f, f.status === 'done' ? 'seen' : 'done')} className="text-[11px] px-2.5 py-0.5 rounded font-medium" style={pill}>
                {f.status === 'done' ? 'Reopen' : 'Mark done'}
              </button>
            </div>
          </div>
        ))}
      </div>
      {state.items.length > open.length && (
        <button onClick={() => setShowDone(v => !v)} className="text-[11px] mt-2 underline" style={{ color: 'var(--color-text-muted)' }}>
          {showDone ? 'Hide done' : `Show done (${state.items.length - open.length})`}
        </button>
      )}
    </div>
  )
}
