import { useState } from 'react'
import { Users } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { loadRideFeed } from '../../services/feedApi'
import { loadRecentRides } from '../../services/groupRideApi'
import { loadFeed, setReaction } from '../../services/socialApi'
import FeedRow from './FeedRow'
import RideCard from './RideCard'
import RideResultRow from './RideResultRow'
import RideSharing from './RideSharing'
import { feedByDay, feedItem, mergeFeed, reactionSummary, toggleReaction } from './feed'

const SCOPES = [['all', 'All'], ['groups', 'Groups'], ['friends', 'Friends'], ['mine', 'My rides']]
const muted = { color: 'var(--color-text-muted)' }

// The Social feed: rides shared by group members and friends (CIQ-125), newest first, a page at a
// time, with the groups' events, answers and shared races between them (CIQ-194), by day.
// groups: useGroups().
export default function FeedTab({ userId, groups, onOpenGroups, onOpenFriends }) {
  const [scope, setScope] = useState('all')
  const [sharing, setSharing] = useState(false)
  const [version, setVersion] = useState(0)

  if (sharing) {
    return groups.status === 'ready'
      ? <RideSharing userId={userId} groups={groups} onDone={saved => { setSharing(false); if (saved) setVersion(v => v + 1) }} />
      : <p className="text-sm" style={muted}>Loading your groups…</p>
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Which rides">
          {SCOPES.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}
              className="btn-ghost text-xs whitespace-nowrap min-h-[36px]"
              style={scope === id ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', borderColor: 'var(--color-navy)' } : undefined}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="btn-ghost text-xs ml-auto min-h-[36px]" onClick={() => setSharing(true)}>Ride sharing</button>
      </div>
      <Feed key={`${scope}:${version}`} userId={userId} scope={scope} groups={groups}
        onOpenGroups={onOpenGroups} onOpenFriends={onOpenFriends} onSharing={() => setSharing(true)} />
    </div>
  )
}

function Feed({ userId, scope, groups, onOpenGroups, onOpenFriends, onSharing }) {
  const { profile } = useProfile()
  const rides = useLoad(`${userId}:${scope}`, () => loadRideFeed(scope))
  const groupKey = groups.status === 'ready' ? groups.list.map(g => g.id).join(',') : null
  const withEvents = scope === 'all' || scope === 'groups'
  const events = useLoad(withEvents && groupKey ? `${userId}:${groupKey}` : null, loadFeed, { keep: true })
  const results = useLoad(withEvents && groupKey ? `results:${userId}:${groupKey}` : null, () => loadRecentRides())
  const [mine, setMine] = useState(null) // { for: the loaded events, summary }: reactions as tapped
  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [now] = useState(() => Date.now())

  const failed = [rides, events, results, groups].find(l => l.status === 'error')
  if (failed) {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{failed.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={() => failed.reload()}>Retry</button>
      </div>
    )
  }
  if (rides.status !== 'ready' || (withEvents && (groups.status === 'loading' || (groups.list.length && (events.status !== 'ready' || results.status !== 'ready'))))) {
    return <p className="text-sm" style={muted}>Loading the feed…</p>
  }

  const eventItems = withEvents && events.value ? events.value.rows.map(feedItem) : []
  const resultItems = (withEvents && results.value ? results.value : [])
    .map(e => ({ kind: 'result', key: `result:${e.id}`, at: e.startsAt, event: e }))
  const items = mergeFeed([...eventItems, ...resultItems], rides.value.rides, rides.value.more)
  if (!items.length) return <Empty onOpenGroups={onOpenGroups} onOpenFriends={onOpenFriends} onSharing={onSharing} />

  const summary = mine && mine.for === events.value ? mine.summary : reactionSummary(events.value?.reactions, userId)
  const react = (item, kind, on) => {
    setError(null)
    setMine({ for: events.value, summary: toggleReaction(summary, item.key, kind) })
    setReaction({ groupId: item.groupId, itemKey: item.key, kind, userId, on })
      .catch(err => { setError(err.message); setMine(null) })
  }
  const change = (id, patch) => rides.set(v => ({ ...v, rides: v.rides.map(r => (r.id === id ? { ...r, ...patch } : r)) }))
  const more = async () => {
    setLoadingMore(true)
    setError(null)
    try {
      const next = await loadRideFeed(scope, rides.value.rides.at(-1).at)
      rides.set(v => ({ rides: [...v.rides, ...next.rides], more: next.more }))
    } catch (err) {
      setError(err.message)
    }
    setLoadingMore(false)
  }

  return (
    <div className="space-y-4">
      {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      {feedByDay(items).map(day => (
        <section key={day.date} className="space-y-3" aria-label={day.title}>
          <h2 className="section-title">{day.title}</h2>
          {day.items.map(item => (item.kind === 'ride'
            ? <RideCard key={item.key} ride={item.ride} units={profile.units} now={now} onChange={patch => change(item.ride.id, patch)} />
            : item.kind === 'result' ? (
              <RideResultRow key={item.key} event={item.event} userId={userId} group={groups.list.find(g => g.id === item.event.groupId)} />
            ) : (
              <ul key={`${item.groupId}:${item.key}`}>
                <FeedRow item={item} reactions={summary[item.key]} showGroup={groups.list.length > 1} now={now} onReact={react} />
              </ul>
            )))}
        </section>
      ))}
      {rides.value.more && (
        <button type="button" className="btn-ghost w-full" onClick={more} disabled={loadingMore}>
          {loadingMore ? 'Loading…' : 'Show older rides'}
        </button>
      )}
    </div>
  )
}

function Empty({ onOpenGroups, onOpenFriends, onSharing }) {
  return (
    <div className="card px-5 py-6 flex flex-col items-start gap-3">
      <Users size={20} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
      <div>
        <p className="section-title">No rides here yet</p>
        <p className="text-sm mt-1" style={muted}>
          Rides from your groups and friends appear once they share them. Yours appear once you choose who sees them.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={onSharing}>Share your rides</button>
        <button type="button" className="btn-ghost" onClick={onOpenGroups}>Groups</button>
        <button type="button" className="btn-ghost" onClick={onOpenFriends}>Find friends</button>
      </div>
    </div>
  )
}
