import { useState } from 'react'
import { Settings2, Users } from 'lucide-react'
import SocialEmpty from './SocialEmpty'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { loadRideFeed } from '../../services/feedApi'
import { loadRecentRides } from '../../services/groupRideApi'
import { loadFeed, loadPostedEvents, setReaction } from '../../services/socialApi'
import FeedEvent from './FeedEvent'
import FeedRow from './FeedRow'
import RideCard from './RideCard'
import RideResultRow from './RideResultRow'
import RideSharing from './RideSharing'
import { feedByDay, feedItem, mergeFeed, reactionSummary, toggleReaction } from './feed'

const muted = { color: 'var(--color-text-muted)' }

// The Social feed: the rider's own rides and those shared by group members and friends (CIQ-125),
// newest first, a page at a time, with the groups' events, answers and shared races between them (CIQ-194), by day.
// groups: useGroups().
export default function FeedTab({ userId, groups, onOpenGroups, onOpenFriends }) {
  const [sharing, setSharing] = useState(false)
  const [version, setVersion] = useState(0)

  if (sharing) {
    return groups.status === 'ready'
      ? <RideSharing userId={userId} groups={groups} onDone={saved => { setSharing(false); if (saved) setVersion(v => v + 1) }} />
      : <p className="text-sm" style={muted}>Loading your groups…</p>
  }
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" className="btn-ghost text-xs min-h-[36px] inline-flex items-center gap-1.5 shrink-0" onClick={() => setSharing(true)}>
          <Settings2 size={14} strokeWidth={1.75} aria-hidden="true" /> Ride sharing
        </button>
      </div>
      <Feed key={version} userId={userId} groups={groups}
        onOpenGroups={onOpenGroups} onOpenFriends={onOpenFriends} onSharing={() => setSharing(true)} />
    </div>
  )
}

function Feed({ userId, groups, onOpenGroups, onOpenFriends, onSharing }) {
  const { profile } = useProfile()
  const rides = useLoad(userId, () => loadRideFeed())
  const groupKey = groups.status === 'ready' ? groups.list.map(g => g.id).join(',') : null
  const events = useLoad(groupKey ? `${userId}:${groupKey}` : null, loadFeed, { keep: true })
  const results = useLoad(groupKey ? `results:${userId}:${groupKey}` : null, () => loadRecentRides())
  // Events the rider can see, in their groups and from friends (CIQ-270).
  const posted = useLoad(`posted:${userId}`, loadPostedEvents, { keep: true })
  const [mine, setMine] = useState(null) // { for: the loaded events, summary }: reactions as tapped
  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [now] = useState(() => Date.now())

  const failed = [rides, events, results, posted, groups].find(l => l.status === 'error')
  if (failed) {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{failed.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={() => failed.reload()}>Retry</button>
      </div>
    )
  }
  if (rides.status !== 'ready' || groups.status === 'loading' || posted.status !== 'ready' || (groups.list.length > 0 && (events.status !== 'ready' || results.status !== 'ready'))) {
    return <p className="text-sm" style={muted}>Loading the feed…</p>
  }

  // group_feed() still keys a group event's reactions; its card is built from the event itself.
  const eventItems = events.value ? events.value.rows.filter(r => r.kind !== 'event').map(feedItem) : []
  const postedItems = posted.value.events.map(e => ({
    kind: 'event', key: `event:${e.id}`, at: e.createdAt, event: e, riders: posted.value.riders,
    groupId: e.groupId, groupName: groups.list.find(g => g.id === e.groupId)?.name ?? '',
  }))
  const resultItems = (results.value ?? [])
    .map(e => ({ kind: 'result', key: `result:${e.id}`, at: e.startsAt, event: e }))
  const items = mergeFeed([...eventItems, ...postedItems, ...resultItems], rides.value.rides, rides.value.more)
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
      const next = await loadRideFeed(rides.value.rides.at(-1).at)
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
            ) : item.kind === 'event' ? (
              <FeedEvent key={item.key} item={item} userId={userId} units={profile.units} showGroup={groups.list.length > 1}
                now={now} reactions={summary[item.key]} onReact={react} onChanged={posted.reload} />
            ) : (
              <ul key={`${item.groupId}:${item.key}`}>
                <FeedRow item={item} reactions={summary[item.key]} showGroup={groups.list.length > 1} now={now} onReact={react} />
              </ul>
            )))}
        </section>
      ))}
      <GarminNotice rides={rides.value.rides} />
      <WahooNotice rides={rides.value.rides} />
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
    <SocialEmpty icon={Users} title="No rides here yet" testId="feed-empty"
      actions={<>
        <button type="button" className="btn-primary text-xs" onClick={onSharing}>Share your rides</button>
        <button type="button" className="btn-ghost text-xs" onClick={onOpenGroups}>Groups</button>
        <button type="button" className="btn-ghost text-xs" onClick={onOpenFriends}>Find friends</button>
      </>}>
      <p>Your rides show here as you record or import them. Rides from groups and friends appear once they share them.</p>
    </SocialEmpty>
  )
}
