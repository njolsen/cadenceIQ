import { useState } from 'react'
import { CalendarDays, Tag } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import DealItem from './deals/DealItem'
import useDeals from './deals/useDeals'
import { shownDeals } from './deals/deals'
import FeedEvent from './FeedEvent'

const muted = { color: 'var(--color-text-muted)' }

// What the rider has posted (CIQ-294): their events, upcoming or from the last 90 days, and every
// deal and listing of theirs, ended and removed ones too. Posting happens in the feed.
export default function ProfilePosts({ userId, groups, events, onPost }) {
  const deals = useDeals(userId)
  const [editing, setEditing] = useState(null)
  const [now] = useState(() => Date.now())
  const myEvents = (events.data?.events ?? []).filter(e => e.userId === userId).reverse()
  const myDeals = shownDeals(deals.data?.deals ?? [], userId, { mine: true })

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
      <Section title="Your events" icon={CalendarDays} load={events} count={myEvents.length}
        empty="No events yet." post={{ kind: 'event', label: 'Post an event' }} onPost={onPost}>
        {myEvents.map(e => <FeedEvent key={e.id} event={e} events={events} userId={userId} groups={groups} now={now} />)}
      </Section>
      <Section title="Your deals" icon={Tag} load={deals} count={myDeals.length}
        empty="No deals yet." post={{ kind: 'link', label: 'Share a deal' }} onPost={onPost}>
        {myDeals.map(d => (
          <DealItem key={d.id} deal={d} deals={deals} editing={editing === d.id}
            onEdit={() => setEditing(d.id)} onDone={() => setEditing(null)} />
        ))}
      </Section>
    </div>
  )
}

function Section({ title, icon, load, count, empty, post, onPost, children }) {
  return (
    <section className="card p-0 overflow-hidden min-w-0" aria-label={title}>
      <CardHeader icon={icon} title={title} count={load.data && !load.error && count > 0 ? count : undefined} rule className="px-5 py-3" />
      {load.actionError && <p className="px-5 pt-3 text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{load.actionError}</p>}
      {load.error ? (
        <div className="px-5 py-4 text-sm flex items-center gap-3">
          <span style={{ color: 'var(--color-bad-text)' }}>{load.error}</span>
          <button type="button" className="btn-ghost text-xs" onClick={load.retry}>Retry</button>
        </div>
      ) : !load.data ? <p className="px-5 py-4 text-sm" style={muted}>Loading…</p>
        : children.length ? <div className="p-3 space-y-3">{children}</div>
        : (
          <div className="px-5 py-5 flex flex-wrap items-center gap-3">
            <p className="text-sm flex-1 min-w-[10rem]" style={muted}>{empty}</p>
            {onPost && <button type="button" className="btn-ghost border-thin text-xs min-h-[36px]" onClick={() => onPost(post.kind)}>{post.label}</button>}
          </div>
        )}
    </section>
  )
}
