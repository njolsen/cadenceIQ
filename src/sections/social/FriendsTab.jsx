import { useState } from 'react'
import { acceptFriend, blockRider, removeFriend, unblockRider } from '../../services/friendsApi'
import FriendRow from './FriendRow'
import FriendInvite from './FriendInvite'
import FriendFromLink from './FriendFromLink'
import { memberName } from './groups'
import { splitFriends } from './friends'

// Friends (CIQ-253): requests to answer, friends, requests sent and riders blocked, plus the
// rider's own invite link. inviteCode: from a friend link just followed.
export default function FriendsTab({ userId, friends, inviteCode, onInviteDone }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const { list, status, reload } = friends

  async function run(fn, confirm) {
    if (confirm && !window.confirm(confirm)) return
    setBusy(true)
    setError(null)
    try { await fn() } catch (err) { setError(err.message) }
    await reload()
    setBusy(false)
  }

  const { incoming, friends: accepted, outgoing, blocked } = splitFriends(list)
  const action = (label, onClick, danger) => (
    <button className="text-xs underline min-h-8" disabled={busy} onClick={onClick}
      style={{ color: danger ? 'var(--color-bad-text)' : 'var(--color-blue-text)' }}>{label}</button>
  )
  const block = f => action('Block', () => run(() => blockRider(f.userId),
    `Block ${memberName(f)}? You stop being friends, and they won’t see your shared races or rides. They aren’t told.`), true)

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      <aside className="w-full lg:w-72 shrink-0">
        <FriendInvite />
      </aside>

      <div className="flex-1 min-w-0 w-full space-y-4">
        {inviteCode && <FriendFromLink code={inviteCode} onSent={reload} onClose={onInviteDone} />}
        {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        {status === 'loading' && <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading your friends…</p>}
        {status === 'error' && (
          <div className="card px-5 py-4 text-sm flex items-center gap-3">
            <span style={{ color: 'var(--color-bad-text)' }}>{friends.error}</span>
            <button className="btn-ghost text-xs" onClick={reload}>Retry</button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {incoming.length > 0 && (
              <Section title="Friend requests">
                {incoming.map(f => (
                  <FriendRow key={f.userId} rider={f}>
                    <button className="btn-primary text-xs" disabled={busy} onClick={() => run(() => acceptFriend(f.userId))}>Accept</button>
                    {action('Decline', () => run(() => removeFriend(userId, f.userId)))}
                    {block(f)}
                  </FriendRow>
                ))}
              </Section>
            )}

            <Section title="Friends" empty="No friends yet. Send your link, or add someone from a group’s member list.">
              {accepted.map(f => (
                <FriendRow key={f.userId} rider={f}>
                  {action('Unfriend', () => run(() => removeFriend(userId, f.userId), `Unfriend ${memberName(f)}?`))}
                  {block(f)}
                </FriendRow>
              ))}
            </Section>

            {outgoing.length > 0 && (
              <Section title="Requests you sent">
                {outgoing.map(f => (
                  <FriendRow key={f.userId} rider={f}>{action('Cancel request', () => run(() => removeFriend(userId, f.userId)))}</FriendRow>
                ))}
              </Section>
            )}

            {blocked.length > 0 && (
              <Section title="Blocked">
                {blocked.map(f => (
                  <FriendRow key={f.userId} rider={f}>{action('Unblock', () => run(() => unblockRider(userId, f.userId)))}</FriendRow>
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Section({ title, empty, children }) {
  return (
    <section className="card p-0 overflow-hidden" aria-label={title}>
      <h2 className="section-title px-5 py-3">{title}</h2>
      {children.length
        ? <ul>{children}</ul>
        : <p className="px-5 py-3 text-sm" style={{ borderTop: 'var(--border)', color: 'var(--color-text-muted)' }}>{empty}</p>}
    </section>
  )
}
