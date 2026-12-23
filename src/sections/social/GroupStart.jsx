import { useState } from 'react'
import { createGroup, joinGroup } from '../../services/socialApi'
import { cleanCode, cleanGroup, LIMITS } from './groups'

const input = 'w-full rounded px-2.5 py-1.5 text-sm'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }

// Start a group or join one with its code. onDone(groupId) after either.
export default function GroupStart({ initialCode, empty, onDone }) {
  const [mode, setMode] = useState(initialCode ? 'join' : empty ? 'create' : null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [code, setCode] = useState(initialCode ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function run(fn) {
    setBusy(true)
    setError(null)
    try {
      const gid = await fn()
      setName(''); setDescription(''); setCode(''); setMode(null)
      await onDone(gid)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function submitCreate(e) {
    e.preventDefault()
    const { group, error: problem } = cleanGroup({ name, description })
    if (problem) { setError(problem); return }
    run(() => createGroup(group))
  }

  function submitJoin(e) {
    e.preventDefault()
    const clean = cleanCode(code)
    if (!clean) { setError('An invite code is 12 letters and numbers, like 3f9a0c21b7d4.'); return }
    run(() => joinGroup(clean))
  }

  return (
    <div className="card px-4 py-3 space-y-3">
      <div className="grid grid-cols-2 p-0.5 rounded-lg" role="group" aria-label="Start or join a group"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' }}>
        {[['create', 'New group'], ['join', 'Join with a code']].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => { setMode(key); setError(null) }}
            className="text-xs font-semibold px-2 py-1.5 rounded-md whitespace-nowrap transition-colors"
            style={mode === key
              ? { backgroundColor: 'var(--color-white)', color: 'var(--color-text)', boxShadow: '0 1px 2px rgb(var(--rgb-ink) / 0.12)' }
              : { color: 'var(--color-text-muted)' }}>{label}</button>
        ))}
      </div>

      {mode === 'create' && (
        <form onSubmit={submitCreate} className="space-y-2">
          <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Name
            <input className={input} style={inputStyle} value={name} maxLength={LIMITS.groupName}
              onChange={e => setName(e.target.value)} placeholder="Tuesday crew" autoFocus />
          </label>
          <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
            What it is (optional)
            <textarea className={input} style={inputStyle} rows={2} value={description} maxLength={LIMITS.groupDescription}
              onChange={e => setDescription(e.target.value)} placeholder="Club rides from the bike shop, Tuesdays and Saturdays" />
          </label>
          <button className="btn-primary text-xs w-full" disabled={busy}>{busy ? 'Creating…' : 'Create group'}</button>
        </form>
      )}

      {mode === 'join' && (
        <form onSubmit={submitJoin} className="space-y-2">
          <label className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>
            Invite code or link
            <input className={`${input} data-value`} style={inputStyle} value={code}
              onChange={e => setCode(e.target.value)} placeholder="3f9a0c21b7d4" autoFocus spellCheck={false} />
          </label>
          <button className="btn-primary text-xs w-full" disabled={busy}>{busy ? 'Joining…' : 'Join group'}</button>
        </form>
      )}

      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
