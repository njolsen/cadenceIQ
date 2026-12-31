import { useState } from 'react'
import { approveFollow, blockRider, removeFollower, unblockRider } from '../../services/followsApi'
import RiderRow from './RiderRow'
import RiderMenu from './RiderMenu'
import FollowButton from './FollowButton'
import FollowLink from './FollowLink'
import FollowFromLink from './FollowFromLink'
import FollowLists from './FollowLists'
import { memberName } from './events'
import { splitFollows } from './follows'
import { suggestedRiders } from './suggestions'

// Riders (CIQ-317): requests to approve, who you follow and who follows you, riders to follow,
// your own link and anyone you blocked. followCodeFromLink: from a link just opened.
export default function RidersTab({ userId, follows, inviteCode, onInviteDone }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const { list, status, reload } = follows

  async function run(fn, confirm) {
    if (confirm && !window.confirm(confirm)) return
    setBusy(true)
    setError(null)
    try { await fn() } catch (err) { setError(err.message) }
    await reload()
    setBusy(false)
  }

  const { requests, blocked } = splitFollows(list)
  const suggested = suggestedRiders(follows.testers, list, userId)
  // Block is rare and cannot be taken back by a slip: it sits in a More menu and asks first (CIQ-313).
  const block = f => (
    <RiderMenu name={memberName(f)} busy={busy} actions={[{ label: 'Block…', onClick: () => run(() => blockRider(f.userId),
      `Block ${memberName(f)}? Neither of you follows the other any more, and they won’t see your events, rides or deals. They aren’t told.`) }]} />
  )
  // With nobody yet, the link is the page's one job, so it leads instead of waiting in a side column.
  const bare = status === 'ready' && list.length === 0

  return (
    <div className={`flex flex-col gap-5 items-start ${bare ? '' : 'lg:flex-row'}`}>
      <aside className={`w-full shrink-0 ${bare ? '' : 'lg:w-72'}`}>
        <FollowLink lead={bare} />
      </aside>

      <div className="flex-1 min-w-0 w-full space-y-4">
        {inviteCode && <FollowFromLink code={inviteCode} onSent={reload} onClose={onInviteDone} />}
        {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        {status === 'loading' && <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading your riders…</p>}
        {status === 'error' && (
          <div className="card px-5 py-4 text-sm flex items-center gap-3">
            <span style={{ color: 'var(--color-bad-text)' }}>{follows.error}</span>
            <button className="btn-ghost text-xs" onClick={reload}>Retry</button>
          </div>
        )}

        {status === 'ready' && (
          <>
            {requests.length > 0 && (
              <Section title="Follow requests">
                {requests.map(f => (
                  <RiderRow key={f.userId} rider={f}>
                    <button className="btn-primary text-xs min-h-11 sm:min-h-8" disabled={busy} onClick={() => run(() => approveFollow(f.userId))}>Approve</button>
                    <button type="button" className="btn-ghost text-xs min-h-11 sm:min-h-8" disabled={busy}
                      onClick={() => run(() => removeFollower(userId, f.userId))}>Decline</button>
                    {block(f)}
                  </RiderRow>
                ))}
              </Section>
            )}

            <FollowLists userId={userId} follows={follows} block={block} />

            {suggested.length > 0 && (
              <Section title="Riders to follow">
                {suggested.map(f => (
                  <RiderRow key={f.userId} rider={f} note={f.followsYou ? 'Follows you' : 'Beta tester'}>
                    <FollowButton rider={f} userId={userId} follows={follows} onError={setError} />
                  </RiderRow>
                ))}
              </Section>
            )}

            {blocked.length > 0 && (
              <Section title="Blocked">
                {blocked.map(f => (
                  <RiderRow key={f.userId} rider={f}>
                    <button type="button" className="btn-ghost text-xs min-h-8" disabled={busy}
                      onClick={() => run(() => unblockRider(userId, f.userId))}>Unblock</button>
                  </RiderRow>
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Section({ title, children }) {
  return (
    <section className="card p-0" aria-label={title}>
      <h2 className="section-title px-5 py-3">{title}</h2>
      <ul>{children}</ul>
    </section>
  )
}
