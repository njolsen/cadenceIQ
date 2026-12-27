import { Fragment, useEffect, useRef, useState } from 'react'
import EmptyState from '../../components/EmptyState'
import { RidersDrawing } from '../../components/EmptyDrawings'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { eventsSince } from './groups'
import { loadRideFeed } from '../../services/feedApi'
import { loadRecentRides } from '../../services/groupRideApi'
import { loadFeed, setReaction } from '../../services/socialApi'
import FeedEvent from './FeedEvent'
import FeedRow from './FeedRow'
import Composer from './Composer'
import FeedRail from './FeedRail'
import DealItem from './deals/DealItem'
import useDeals from './deals/useDeals'
import { shownDeals } from './deals/deals'
import RideCard from './RideCard'
import RideResultRow from './RideResultRow'
import RideSharing from './RideSharing'
import { feedByDay, feedItem, mergeFeed, reactionSummary, toggleReaction } from './feed'
import { APP_LAYOUT } from '../../lib/native'

const muted = { color: 'var(--color-text-muted)' }

// The Social feed, home of Social (CIQ-294): post an event or a deal at the top, then the rider's
// own rides and those shared by group members and friends (CIQ-125), events, deals, and the
// groups' answers and shared races (CIQ-194), newest first, by day. Beside it, riders to add and
// what's coming up. groups: useGroups(), friends: useFriends(); onOpen(view) leaves for groups,
// friends or the scoreboard.
// kind / onKind: what the app's + menu picked to post (CIQ-308).
export default function FeedTab({ userId, groups, friends, events, onOpen, kind, onKind }) {
  const [sharing, setSharing] = useState(false)
  const [version, setVersion] = useState(0)

  if (sharing) {
    return groups.status === 'ready'
      ? <RideSharing userId={userId} groups={groups} onDone={saved => { setSharing(false); if (saved) setVersion(v => v + 1) }} />
      : <p className="text-sm" style={muted}>Loading your groups…</p>
  }
  return <Feed key={version} userId={userId} groups={groups} friends={friends} events={events} onOpen={onOpen} onSharing={() => setSharing(true)} kind={kind} onKind={onKind} />
}

function Failed({ error, onRetry }) {
  return (
    <div className="card px-5 py-4 text-sm flex items-center gap-3">
      <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>
      <button type="button" className="btn-ghost text-xs" onClick={onRetry}>Retry</button>
    </div>
  )
}

function Feed({ userId, groups, friends, events, onOpen, onSharing, kind, onKind }) {
  const { profile } = useProfile()
  const rides = useLoad(userId, () => loadRideFeed())
  const groupKey = groups.status === 'ready' ? groups.list.map(g => g.id).join(',') : null
  const rows = useLoad(groupKey ? `${userId}:${groupKey}` : null, loadFeed, { keep: true })
  const results = useLoad(groupKey ? `results:${userId}:${groupKey}` : null, () => loadRecentRides())
  const deals = useDeals(userId)
  const [mine, setMine] = useState(null) // { for: the loaded rows, summary }: reactions as tapped
  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [editing, setEditing] = useState(null) // the deal being edited
  const [openId, setOpenId] = useState(null)   // the event opened from Coming up
  const [now] = useState(() => Date.now())
  const openedRef = useRef(null)
  // On a phone Coming up sits above the feed, so bring the opened event into view.
  useEffect(() => { openedRef.current?.scrollIntoView({ block: 'nearest' }) }, [openId])

  const loading = rides.status === 'loading' || rides.status === 'idle' || groups.status === 'loading'
    || (groups.list.length > 0 && (rows.status === 'loading' || results.status === 'loading'))

  // group_feed() still keys a group event's reactions; its card is built from the event itself.
  const summary = mine && mine.for === rows.value ? mine.summary : reactionSummary(rows.value?.reactions, userId)
  const react = (item, kind, on) => {
    setError(null)
    setMine({ for: rows.value, summary: toggleReaction(summary, item.key, kind) })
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

  const failed = [rides, rows, results, groups].find(l => l.status === 'error')
  const all = events.data?.events ?? []
  const upcoming = all.filter(e => e.startsAt >= eventsSince(now))
  const opened = all.find(e => e.id === openId)
  const eventCard = e => (
    <FeedEvent event={e} events={events} userId={userId} groups={groups} now={now}
      item={{ key: `event:${e.id}`, groupId: e.groupId }} reactions={summary[`event:${e.id}`]} onReact={react} />
  )
  const monthAgo = new Date(now - 30 * 86400000).toISOString()
  const items = loading || failed ? [] : mergeFeed([
    ...(rows.value?.rows ?? []).filter(r => r.kind !== 'event').map(feedItem),
    ...all.filter(e => e.createdAt >= monthAgo && e.id !== openId).map(e => ({ kind: 'event', key: `event:${e.id}`, at: e.createdAt, event: e })),
    ...shownDeals(deals.data?.deals ?? [], userId, { now: deals.now }).map(d => ({ kind: 'deal', key: `deal:${d.id}`, at: d.createdAt, deal: d })),
    ...(results.value ?? []).map(e => ({ kind: 'result', key: `result:${e.id}`, at: e.startsAt, event: e })),
  ], rides.value.rides, rides.value.more)
  const removed = (deals.data?.deals ?? []).filter(d => d.userId === userId && d.removedAt).length

  const rail = part => (
    <FeedRail part={part} userId={userId} groups={groups} friends={friends} rosters={events.data?.rosters ?? {}}
      upcoming={upcoming} onOpenEvent={setOpenId} onOpen={onOpen} />
  )
  const days = feedByDay(items)

  return (
    <div className="grid gap-4 items-start lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className={`min-w-0 ${APP_LAYOUT && !kind ? 'hidden' : ''}`}>
        <Composer groups={groups.list} onEvent={events.add} onDeal={deals.add} onSharing={onSharing}
          bar={!APP_LAYOUT} kind={kind} onKind={APP_LAYOUT ? onKind : undefined} />
      </div>
      <aside className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
        <div className="hidden lg:block">{rail()}</div>
        <div className="lg:hidden">{rail('top')}</div>
      </aside>

      <div className="min-w-0 space-y-4">
        {[error, deals.actionError, events.actionError].filter(Boolean).map(m => (
          <p key={m} className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{m}</p>
        ))}
        {events.error && <Failed error={events.error} onRetry={events.retry} />}
        {deals.error && <Failed error={deals.error} onRetry={deals.retry} />}
        {removed > 0 && (
          <p className="text-xs rounded px-3 py-2" role="note" data-testid="deals-removed-note"
            style={{ color: 'var(--color-bad-text)', backgroundColor: 'rgb(var(--rgb-bad) / 0.08)' }}>
            CadenceIQ removed {removed === 1 ? 'one of your posts' : `${removed} of your posts`}.{' '}
            <button type="button" className="underline font-medium" onClick={() => onOpen('profile')}>See why in My profile</button>
          </p>
        )}
        {opened && (
          <section ref={openedRef} aria-label="Opened event" className="space-y-2">
            {eventCard(opened)}
            <button type="button" className="btn-ghost text-xs" onClick={() => setOpenId(null)}>Close</button>
          </section>
        )}
        {failed && <Failed error={failed.error} onRetry={failed.reload} />}
        {!failed && loading && <p className="text-sm" style={muted}>Loading the feed…</p>}
        {!failed && !loading && !items.length && events.data && deals.data && <Empty onSharing={onSharing} />}
        {days.map((day, i) => (
          <Fragment key={day.date}>
          <section className="space-y-3" aria-label={day.title}>
            <h2 className="section-title">{day.title}</h2>
            {day.items.map(item => (item.kind === 'ride'
              ? <RideCard key={item.key} ride={item.ride} units={profile.units} now={now} onChange={patch => change(item.ride.id, patch)} />
              : item.kind === 'result' ? (
                <RideResultRow key={item.key} event={item.event} userId={userId} group={groups.list.find(g => g.id === item.event.groupId)} />
              ) : item.kind === 'event' ? (
                <div key={item.key}>{eventCard(item.event)}</div>
              ) : item.kind === 'deal' ? (
                <DealItem key={item.key} deal={item.deal} deals={deals} editing={editing === item.deal.id}
                  onEdit={() => setEditing(item.deal.id)} onDone={() => setEditing(null)} />
              ) : (
                <ul key={`${item.groupId}:${item.key}`}>
                  <FeedRow item={item} reactions={summary[item.key]} showGroup={groups.list.length > 1} now={now} onReact={react} />
                </ul>
              )))}
          </section>
          {i === 0 && <div className="lg:hidden">{rail('more')}</div>}
          </Fragment>
        ))}
        {!days.length && <div className="lg:hidden">{rail('more')}</div>}
        {!failed && !loading && (
          <>
            <GarminNotice rides={rides.value.rides} />
            <WahooNotice rides={rides.value.rides} />
            {rides.value.more && (
              <button type="button" className="btn-ghost w-full" onClick={more} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : 'Show older posts'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Empty({ onSharing }) {
  return (
    <EmptyState drawing={<RidersDrawing />} title="Nothing here yet" testId="feed-empty"
      actions={<button type="button" className="btn-primary text-[13px] px-4 py-2" onClick={onSharing}>Share your rides</button>}>
      Your rides show here as you record or import them, with events and deals you or your riders post. Rides from groups and friends appear once they share them.
    </EmptyState>
  )
}
