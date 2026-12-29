import { Fragment, useEffect, useRef, useState } from 'react'
import EmptyState from '../../components/EmptyState'
import { RidersDrawing } from '../../components/EmptyDrawings'
import GarminNotice from '../../components/GarminNotice'
import WahooNotice from '../../components/WahooNotice'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { eventsSince } from './events'
import { loadRideFeed } from '../../services/feedApi'
import { loadRecentRides } from '../../services/groupRideApi'
import FeedEvent from './FeedEvent'
import Composer from './Composer'
import FeedRail from './FeedRail'
import DealItem from './deals/DealItem'
import useDeals from './deals/useDeals'
import { shownDeals } from './deals/deals'
import RideCard from './RideCard'
import RideResultRow from './RideResultRow'
import RideSharing from './RideSharing'
import { feedByDay, mergeFeed } from './feed'
import { APP_LAYOUT } from '../../lib/native'

const muted = { color: 'var(--color-text-muted)' }

// The Social feed, home of Social (CIQ-294): post an event or a deal at the top, then the rider's
// own rides and those of riders they follow (CIQ-125, CIQ-317), events, deals and finished group
// rides, newest first, by day. Beside it, riders to follow and what's coming up. follows:
// useFollows(); onOpen(view) leaves for Riders or the scoreboard.
// kind / onKind: what the app's + menu picked to post (CIQ-308).
export default function FeedTab({ userId, follows, events, onOpen, kind, onKind }) {
  const [sharing, setSharing] = useState(false)
  const [version, setVersion] = useState(0)

  if (sharing) return <RideSharing userId={userId} onDone={saved => { setSharing(false); if (saved) setVersion(v => v + 1) }} />
  return <Feed key={version} userId={userId} follows={follows} events={events} onOpen={onOpen} onSharing={() => setSharing(true)} kind={kind} onKind={onKind} />
}

function Failed({ error, onRetry }) {
  return (
    <div className="card px-5 py-4 text-sm flex items-center gap-3">
      <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>
      <button type="button" className="btn-ghost text-xs" onClick={onRetry}>Retry</button>
    </div>
  )
}

function Feed({ userId, follows, events, onOpen, onSharing, kind, onKind }) {
  const { profile } = useProfile()
  const rides = useLoad(userId, () => loadRideFeed())
  const results = useLoad(`results:${userId}`, () => loadRecentRides())
  const deals = useDeals(userId)
  const [error, setError] = useState(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [editing, setEditing] = useState(null) // the deal being edited
  const [openId, setOpenId] = useState(null)   // the event opened from Coming up
  const [now] = useState(() => Date.now())
  const openedRef = useRef(null)
  // On a phone Coming up sits above the feed, so bring the opened event into view.
  useEffect(() => { openedRef.current?.scrollIntoView({ block: 'nearest' }) }, [openId])

  const loading = [rides, results].some(l => l.status === 'loading' || l.status === 'idle')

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

  const failed = [rides, results].find(l => l.status === 'error')
  const all = events.data?.events ?? []
  const upcoming = all.filter(e => e.startsAt >= eventsSince(now))
  const opened = all.find(e => e.id === openId)
  const eventCard = e => <FeedEvent event={e} events={events} userId={userId} now={now} />
  const monthAgo = new Date(now - 30 * 86400000).toISOString()
  const items = loading || failed ? [] : mergeFeed([
    ...all.filter(e => e.createdAt >= monthAgo && e.id !== openId).map(e => ({ kind: 'event', key: `event:${e.id}`, at: e.createdAt, event: e })),
    ...shownDeals(deals.data?.deals ?? [], userId, { now: deals.now }).map(d => ({ kind: 'deal', key: `deal:${d.id}`, at: d.createdAt, deal: d })),
    ...(results.value ?? []).map(e => ({ kind: 'result', key: `result:${e.id}`, at: e.startsAt, event: e })),
  ], rides.value.rides, rides.value.more)
  const removed = (deals.data?.deals ?? []).filter(d => d.userId === userId && d.removedAt).length

  const rail = part => (
    <FeedRail part={part} userId={userId} follows={follows}
      upcoming={upcoming} onOpenEvent={setOpenId} onOpen={onOpen} onSharing={onSharing} />
  )
  const days = feedByDay(items)

  return (
    <div className="grid gap-4 items-start lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className={`min-w-0 ${APP_LAYOUT && !kind ? 'hidden' : ''}`}>
        <Composer onEvent={events.add} onDeal={deals.add}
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
                <RideResultRow key={item.key} event={item.event} userId={userId} />
              ) : item.kind === 'event' ? (
                <div key={item.key}>{eventCard(item.event)}</div>
              ) : item.kind === 'deal' ? (
                <DealItem key={item.key} deal={item.deal} deals={deals} editing={editing === item.deal.id}
                  onEdit={() => setEditing(item.deal.id)} onDone={() => setEditing(null)} />
              ) : null))}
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
      Your rides show here as you record or import them, with events and deals. Rides from riders you follow appear once they share them.
    </EmptyState>
  )
}
