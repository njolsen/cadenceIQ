import { useState } from 'react'
import { Copy, RefreshCw } from 'lucide-react'
import { deleteGroup, newInviteCode, removeMember, setShareRaces, setShareRides, updateGroup } from '../../services/socialApi'
import { cleanGroup, inviteLink, LIMITS } from './groups'
import { webOrigin } from '../../lib/native'

const input = 'w-full rounded px-2.5 py-1.5 text-sm'
const inputStyle = { border: 'var(--border)', backgroundColor: 'var(--color-surface)' }

// The group's name and description, the invite (owner), sharing my races and rides, leave / delete.
export default function GroupHeader({ userId, group, isOwner, memberCount, onChanged, onGone }) {
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({ name: group.name, description: group.description })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  async function act(fn) {
    setBusy(true)
    setError(null)
    try { await fn() } catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  function save(e) {
    e.preventDefault()
    const { group: clean, error: problem } = cleanGroup(form)
    if (problem) { setError(problem); return }
    act(async () => { await updateGroup(group.id, clean); setEditing(false); await onChanged() })
  }

  const link = inviteLink(webOrigin(), group.inviteCode)
  const copy = () => navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })

  const freshCode = () => {
    if (!window.confirm('Make a new invite code? The old code and link stop working; people already in the group stay.')) return
    act(async () => { await newInviteCode(group.id); await onChanged() })
  }
  const remove = () => {
    if (!window.confirm(`Delete ${group.name}? Its events and everyone's answers go for good.`)) return
    act(async () => { await deleteGroup(group.id); onGone() })
  }
  const leave = () => {
    if (!window.confirm(`Leave ${group.name}? You'll need a new invite to come back.`)) return
    act(async () => { await removeMember(group.id, userId); onGone() })
  }
  const toggleShare = save => e => {
    const share = e.target.checked
    act(async () => { await save(group.id, userId, share); await onChanged() })
  }

  return (
    <div className="card px-5 py-4 space-y-3">
      {editing ? (
        <form onSubmit={save} className="space-y-2">
          <input className={input} style={inputStyle} value={form.name} maxLength={LIMITS.groupName}
            onChange={e => setForm(f => ({ ...f, name: e.target.value }))} aria-label="Group name" />
          <textarea className={input} style={inputStyle} rows={2} value={form.description} maxLength={LIMITS.groupDescription}
            onChange={e => setForm(f => ({ ...f, description: e.target.value }))} aria-label="What it is" />
          <div className="flex gap-2">
            <button className="btn-primary text-xs" disabled={busy}>Save</button>
            <button type="button" className="btn-ghost text-xs" onClick={() => { setEditing(false); setForm({ name: group.name, description: group.description }) }}>Cancel</button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold leading-tight">{group.name}</h2>
            {group.description && <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>{group.description}</p>}
            {memberCount != null && (
              <p className="text-xs mt-1" style={{ color: 'var(--color-text-muted)' }}>
                <span className="data-value">{memberCount}</span> {memberCount === 1 ? 'member' : 'members'}
              </p>
            )}
          </div>
          {isOwner && <button className="btn-ghost text-xs shrink-0" onClick={() => setEditing(true)}>Edit</button>}
        </div>
      )}

      <div className="pt-3 space-y-2 text-sm" style={{ borderTop: 'var(--border)' }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Invite code</span>
          <span className="data-value font-semibold tracking-wide">{group.inviteCode}</span>
          <button className="btn-ghost text-xs inline-flex items-center gap-1" onClick={copy}>
            <Copy size={12} strokeWidth={1.75} /> {copied ? 'Link copied' : 'Copy invite link'}
          </button>
          {isOwner && (
            <button className="btn-ghost text-xs inline-flex items-center gap-1" onClick={freshCode} disabled={busy}>
              <RefreshCw size={12} strokeWidth={1.75} /> New code
            </button>
          )}
        </div>
        <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
          Anyone with the code and a CadenceIQ account can join. Send it only to people you ride with.
        </p>

        <label className="flex items-start gap-2 cursor-pointer pt-1">
          <input type="checkbox" className="mt-0.5" checked={group.mine.shareRaces} onChange={toggleShare(setShareRaces)} disabled={busy} />
          <span>
            Share my upcoming races with this group
            <span className="block text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
              Name, date, priority and place only. Off by default; your results stay private.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-2 cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={group.mine.shareRides} onChange={toggleShare(setShareRides)} disabled={busy} />
          <span>
            Share my finished rides with this group
            <span className="block text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
              From now on, in the group's feed: time, distance and climbing. Title, route, power and heart rate
              only as set in Feed, Ride sharing. Rides from Strava or Garmin Connect are never shared. Off by default.
            </span>
          </span>
        </label>
      </div>

      <div className="flex flex-wrap gap-2 pt-1">
        {isOwner
          ? <button className="text-xs underline" style={{ color: 'var(--color-bad-text)' }} onClick={remove} disabled={busy}>Delete group</button>
          : <button className="text-xs underline" style={{ color: 'var(--color-bad-text)' }} onClick={leave} disabled={busy}>Leave group</button>}
      </div>
      {error && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
