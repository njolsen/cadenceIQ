import { useState } from 'react'
import { Users } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import { removeFollower } from '../../services/followsApi'
import RiderRow from './RiderRow'
import FollowButton from './FollowButton'
import { memberName } from './events'
import { splitFollows } from './follows'

const muted = { color: 'var(--color-text-muted)' }

// Following and followers, with their counts (CIQ-317): on My profile and on Riders.
// block(rider): an extra button, where the page offers one.
export default function FollowLists({ userId, follows, block }) {
  const [tab, setTab] = useState('following')
  const [error, setError] = useState(null)
  const { following, asked, followers } = splitFollows(follows.list)
  const lists = [
    { key: 'following', label: 'Following', count: following.length, rows: [...following, ...asked], empty: 'You aren’t following anyone yet.' },
    { key: 'followers', label: 'Followers', count: followers.length, rows: followers, empty: 'Nobody follows you yet.' },
  ]
  const shown = lists.find(l => l.key === tab)

  async function remove(f) {
    if (!window.confirm(`Remove ${memberName(f)} as a follower? They stop seeing your events and rides.`)) return
    setError(null)
    try { await removeFollower(userId, f.userId) } catch (err) { setError(err.message) }
    await follows.reload()
  }

  return (
    <section className="card p-0 overflow-hidden" aria-label="Followers and following">
      <CardHeader icon={Users} title="Following and followers" rule className="px-5 py-3" />
      <div className="grid grid-cols-2">
        {lists.map(l => (
          <button key={l.key} type="button" aria-pressed={tab === l.key} onClick={() => setTab(l.key)} className="px-5 py-3 text-left"
            style={{ borderBottom: tab === l.key ? '2px solid var(--color-navy)' : 'var(--border)' }}>
            <span className="data-value text-[22px] font-semibold leading-none">{follows.status === 'ready' ? l.count : '–'}</span>
            <span className="block text-xs" style={muted}>{l.label}</span>
          </button>
        ))}
      </div>
      {error && <p className="px-5 py-2 text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      {follows.status === 'error' ? (
        <p className="px-5 py-3 text-sm" style={{ color: 'var(--color-bad-text)' }}>
          {follows.error} <button type="button" className="underline" onClick={follows.reload}>Retry</button>
        </p>
      ) : follows.status !== 'ready' ? <p className="px-5 py-3 text-sm" style={muted}>Loading…</p>
        : !shown.rows.length ? <p className="px-5 py-3 text-sm" style={muted}>{shown.empty}</p> : (
          <ul>
            {shown.rows.map(f => (
              <RiderRow key={f.userId} rider={f}>
                <FollowButton rider={f} userId={userId} follows={follows} onError={setError} />
                {tab === 'followers' && (
                  <button type="button" className="btn-ghost text-xs min-h-8" aria-label={`Remove follower ${memberName(f)}`} onClick={() => remove(f)}>Remove</button>
                )}
                {block?.(f)}
              </RiderRow>
            ))}
          </ul>
        )}
    </section>
  )
}
