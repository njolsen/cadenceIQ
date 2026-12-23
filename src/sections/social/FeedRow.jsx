import { CalendarCheck, CalendarPlus, Flag } from 'lucide-react'
import Avatar from '../../components/Avatar'
import FeedReactions from './FeedReactions'
import { actorName, feedText, timeAgo } from './feed'

const KIND_ICON = { event: CalendarPlus, rsvp: CalendarCheck, race: Flag }

// One line of the feed, GitHub-style: photo, 'Sam K. is going to Tuesday hammer', the group and
// how long ago, then the reactions. A posted event has its own card (FeedEvent).
// item: from feedItem(); reactions: { [kind]: { count, mine } }; showGroup: the rider is in more than one group.
export default function FeedRow({ item, reactions, showGroup, now, onReact }) {
  const Icon = KIND_ICON[item.kind] ?? CalendarPlus
  const text = feedText(item)
  const name = actorName(item)
  return (
    <li className="card flex gap-3 px-5 py-3">
      <div className="relative shrink-0 self-start">
        <Avatar firstName={item.firstName} lastName={item.lastInitial} avatarUrl={item.avatarUrl} size={32} />
        <span className="absolute -bottom-1 -right-1 w-[18px] h-[18px] rounded-full flex items-center justify-center"
          style={{ backgroundColor: 'var(--color-surface)', border: 'var(--border)' }} aria-hidden="true">
          <Icon size={11} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug">
          <span className="font-semibold">{name}</span>{' '}
          <span style={{ color: 'var(--color-text-muted)' }}>{text.action}</span>
          {text.what && <>{' '}<span className="font-medium">{text.what}</span></>}
        </p>
        <p className="text-[12px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
          {[text.note, showGroup && item.groupName].filter(Boolean).join(' · ')}
          {text.note || showGroup ? ' · ' : ''}<time dateTime={item.at} title={new Date(item.at).toLocaleString()}>{timeAgo(item.at, now)}</time>
        </p>
        <div className="mt-2"><FeedReactions item={item} reactions={reactions} onReact={onReact} /></div>
      </div>
    </li>
  )
}
