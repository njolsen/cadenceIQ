import { useState } from 'react'
import DealItem from './deals/DealItem'
import useDeals from './deals/useDeals'
import { shownDeals } from './deals/deals'
import FeedEvent from './FeedEvent'
import useEvents from './useEvents'

const muted = { color: 'var(--color-text-muted)' }

// What the rider has posted (CIQ-294): their events, upcoming or from the last 90 days, and every
// deal and listing of theirs, ended and removed ones too. Posting happens in the feed.
export default function ProfilePosts({ userId, groups }) {
  const events = useEvents(groups)
  const deals = useDeals(userId)
  const [editing, setEditing] = useState(null)
  const [now] = useState(() => Date.now())
  const myEvents = (events.data?.events ?? []).filter(e => e.userId === userId).reverse()
  const myDeals = shownDeals(deals.data?.deals ?? [], userId, { mine: true })

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Section title="Your events" load={events} empty="No events yet. Post one from the feed.">
        {myEvents.map(e => <FeedEvent key={e.id} event={e} events={events} userId={userId} groups={groups} now={now} />)}
      </Section>
      <Section title="Your deals" load={deals} empty="No deals yet. Share one or sell something from the feed.">
        {myDeals.map(d => (
          <DealItem key={d.id} deal={d} deals={deals} editing={editing === d.id}
            onEdit={() => setEditing(d.id)} onDone={() => setEditing(null)} />
        ))}
      </Section>
    </div>
  )
}

function Section({ title, load, empty, children }) {
  return (
    <section className="space-y-3 min-w-0" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {load.actionError && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{load.actionError}</p>}
      {load.error ? (
        <div className="card px-5 py-4 text-sm flex items-center gap-3">
          <span style={{ color: 'var(--color-bad-text)' }}>{load.error}</span>
          <button type="button" className="btn-ghost text-xs" onClick={load.retry}>Retry</button>
        </div>
      ) : !load.data ? <p className="text-sm" style={muted}>Loading…</p>
        : children.length ? children : <p className="card px-5 py-4 text-sm" style={muted}>{empty}</p>}
    </section>
  )
}
