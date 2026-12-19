import { useState } from 'react'
import { Users } from 'lucide-react'
import { useProfile } from '../../context/ProfileContext'
import { useLoad } from '../../hooks/useLoad'
import { loadFeed, setReaction } from '../../services/socialApi'
import FeedRow from './FeedRow'
import { dedupeRides, feedByDay, feedItem, reactionSummary, toggleReaction } from './feed'

// The Social feed (CIQ-194): the last 30 days in the rider's groups, newest first, by day:
// events posted, who's going, races members share and rides members share (each rider turns
// that on per group). Reactions save at once and show before the save comes back.
// groups: useGroups(); onOpenGroups(): to the Groups tab.
export default function FeedTab({ userId, groups, onOpenGroups }) {
  const { profile } = useProfile()
  const groupKey = groups.status === 'ready' ? groups.list.map(g => g.id).join(',') : null
  const feed = useLoad(groupKey && groupKey.length ? `${userId}:${groupKey}` : null, loadFeed, { keep: true })
  const [mine, setMine] = useState(null) // { for: the loaded feed, summary }: the reactions as tapped, until the next load
  const [error, setError] = useState(null)
  const [now] = useState(() => Date.now())

  if (groups.status === 'error' || feed.status === 'error') {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{feed.error ?? groups.error}</span>
        <button className="btn-ghost text-xs" onClick={() => (feed.status === 'error' ? feed.reload() : groups.reload())}>Retry</button>
      </div>
    )
  }
  if (groups.status === 'loading' || (groups.list.length && feed.status !== 'ready')) {
    return <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading the feed…</p>
  }

  const items = feed.value ? dedupeRides(feed.value.rows.map(feedItem)) : []
  if (!groups.list.length || !items.length) {
    return (
      <div className="card px-5 py-6 flex flex-col items-start gap-3">
        <Users size={20} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
        <div>
          <p className="section-title">{groups.list.length ? 'Nothing in your groups yet' : 'Your feed comes from your groups'}</p>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }}>
            {groups.list.length
              ? 'Post a group ride, answer one, or share your races or rides with a group from its page, and it shows here.'
              : 'Start a group for your club or Tuesday crew, or join one with an invite code. Rides, races and events your groups share show up here.'}
          </p>
        </div>
        <button className="btn-primary" onClick={onOpenGroups}>{groups.list.length ? 'Open your groups' : 'Start or join a group'}</button>
      </div>
    )
  }

  const summary = mine?.for === feed.value ? mine.summary : reactionSummary(feed.value.reactions, userId)
  const react = (item, kind, on) => {
    setError(null)
    setMine({ for: feed.value, summary: toggleReaction(summary, item.key, kind) })
    setReaction({ groupId: item.groupId, itemKey: item.key, kind, userId, on })
      .catch(err => { setError(err.message); setMine(null) })
  }
  const showGroup = groups.list.length > 1

  return (
    <div className="space-y-4">
      {error && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
      {feedByDay(items).map(day => (
        <section key={day.date} className="card p-0 overflow-hidden" aria-label={day.title}>
          <h2 className="section-title px-5 py-3">{day.title}</h2>
          <ul>
            {day.items.map(item => (
              <FeedRow key={`${item.groupId}:${item.key}`} item={item} reactions={summary[item.key]} units={profile.units}
                showGroup={showGroup} now={now} onReact={react} />
            ))}
          </ul>
        </section>
      ))}
      <p className="text-[12px]" style={{ color: 'var(--color-text-muted)' }}>
        The last 30 days in your groups. Rides show only from riders who share them with a group, and only time, distance and climbing.
      </p>
    </div>
  )
}
