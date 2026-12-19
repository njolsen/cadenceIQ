import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { MAX_FACT, MAX_MEMORIES } from '../../lib/coachMemory'
import Locked from '../Locked'
import { useFeature } from '../../hooks/useTier'
import { addMemory, loadMemories, removeMemory, updateMemory } from '../../services/coachMemoryApi'

const dayLabel = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

// Settings → What the coach remembers (CIQ-73): short facts about you that the AI coach reads
// before every answer ('long rides on Saturdays', 'knee niggle, avoid big gears'). Add, edit,
// delete; works while the coach is off ($0). Signed in only.
export default function CoachMemoryCard() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [memories, setMemories] = useState(null) // null while loading
  const [loadError, setLoadError] = useState(null)
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(null)    // { id, text }
  const [confirmId, setConfirmId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const gate = useFeature('coachMemory') // adding is Base; what's kept stays readable and deletable

  const read = useCallback(() => loadMemories(userId).then(setMemories, err => setLoadError(err.message)), [userId])
  useEffect(() => { read() }, [read])
  const retry = () => { setLoadError(null); read() }

  if (!userId) return null

  async function run(fn) {
    setBusy(true)
    setError(null)
    try { await fn(); return true } catch (err) { setError(err.message); return false } finally { setBusy(false) }
  }
  const add = () => run(async () => { const m = await addMemory(userId, draft); setMemories(ms => [...ms, m]); setDraft('') })
  const save = () => run(async () => { const m = await updateMemory(editing.id, editing.text); setMemories(ms => ms.map(x => (x.id === m.id ? m : x))); setEditing(null) })
  const remove = id => run(async () => { await removeMemory(id); setMemories(ms => ms.filter(x => x.id !== id)); setConfirmId(null) })

  const muted = { color: 'var(--color-text-muted)' }
  const full = (memories?.length ?? 0) >= MAX_MEMORIES
  const field = 'flex-1 min-w-0 rounded-lg px-2.5 py-1.5 text-[13px] outline-none'
  return (
    <section aria-label="What the coach remembers" className="rounded-2xl p-4" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>
      <p className="text-sm font-semibold">What the coach remembers</p>
      <p className="text-[11px] mt-0.5" style={muted}>
        Short notes about you that the AI coach reads before every answer, like &ldquo;long rides on Saturdays&rdquo; or &ldquo;knee niggle, avoid big gears&rdquo;. Only you and the coach see them.
      </p>

      {loadError ? (
        <p className="text-[12px] mt-3" style={{ color: 'var(--color-bad-text)' }}>
          {loadError}. <button onClick={retry} className="font-semibold underline" style={{ color: 'var(--color-blue-text)' }}>Retry</button>
        </p>
      ) : memories === null ? (
        <p className="text-[12px] mt-3" style={muted}>Loading…</p>
      ) : (
        <>
          {memories.length === 0 && <p className="text-[12px] mt-3" style={muted}>Nothing yet.</p>}
          <ul className="mt-2 flex flex-col">
            {memories.map(m => (
              <li key={m.id} className="py-2 flex flex-col gap-1" style={{ borderBottom: 'var(--border)' }}>
                {editing?.id === m.id ? (
                  <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); save() }}>
                    <input value={editing.text} onChange={e => setEditing({ ...editing, text: e.target.value })} maxLength={MAX_FACT} autoFocus
                      aria-label="Edit memory" className={field} style={{ border: 'var(--border)' }} />
                    <button type="submit" disabled={busy} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Save</button>
                    <button type="button" onClick={() => setEditing(null)} className="text-[12px]" style={muted}>Cancel</button>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[13px]">{m.fact}</p>
                    {confirmId === m.id ? (
                      <span className="flex items-center gap-2 text-[12px] shrink-0">
                        <button onClick={() => remove(m.id)} disabled={busy} className="font-semibold" style={{ color: 'var(--color-bad-text)' }}>Delete</button>
                        <button onClick={() => setConfirmId(null)} style={muted}>Keep</button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-2 text-[12px] shrink-0">
                        <button onClick={() => { setConfirmId(null); setEditing({ id: m.id, text: m.fact }) }} className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Edit</button>
                        <button onClick={() => { setEditing(null); setConfirmId(m.id) }} style={muted}>Delete</button>
                      </span>
                    )}
                  </div>
                )}
                <p className="text-[11px]" style={{ color: 'var(--color-faint)' }}>
                  {m.source === 'you' ? 'Added by you' : 'Suggested by the coach'} · {dayLabel(m.createdAt)}{m.updatedAt.slice(0, 16) !== m.createdAt.slice(0, 16) ? ` · edited ${dayLabel(m.updatedAt)}` : ''}
                </p>
              </li>
            ))}
          </ul>
          {!gate.ready ? null : !gate.can ? (
            <div className="mt-3"><Locked feature="coachMemory" note={memories.length ? 'What you added stays here, and you can still delete it. Adding more is part of Base.' : undefined} /></div>
          ) : full ? (
            <p className="text-[12px] mt-3" style={muted}>That&rsquo;s {MAX_MEMORIES}, the most the coach reads. Delete one to add another.</p>
          ) : (
            <form className="flex items-center gap-2 mt-3" onSubmit={e => { e.preventDefault(); add() }}>
              <input value={draft} onChange={e => setDraft(e.target.value)} maxLength={MAX_FACT} placeholder="Something the coach should remember…"
                aria-label="New memory" className={field} style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)' }} />
              <button type="submit" disabled={busy || !draft.trim()} className="btn-primary text-[12px] whitespace-nowrap disabled:opacity-60">Remember</button>
            </form>
          )}
        </>
      )}
      {error && <p className="text-[12px] mt-2" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </section>
  )
}
