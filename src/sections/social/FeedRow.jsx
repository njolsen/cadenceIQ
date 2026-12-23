import { CalendarCheck, CalendarPlus, Flag, Flame, PartyPopper, ThumbsUp } from 'lucide-react'
import Avatar from '../../components/Avatar'
import EventMap from './EventMap'
import { REACTIONS, actorName, feedText, timeAgo } from './feed'

const KIND_ICON = { event: CalendarPlus, rsvp: CalendarCheck, race: Flag }
const REACTION_ICON = { nice: ThumbsUp, fire: Flame, cheer: PartyPopper }

// One line of the feed, GitHub-style: photo, 'Sam K. is going to Tuesday hammer', the group and
// how long ago, then the reactions (tap to add yours, tap again to take it back).
// route: a posted event's route, encoded (CIQ-269).
// item: from feedItem(); reactions: { [kind]: { count, mine } }; showGroup: the rider is in more than one group.
export default function FeedRow({ item, reactions = {}, showGroup, now, onReact, route }) {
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
        {route && <div className="mt-2"><EventMap line={route} /></div>}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {REACTIONS.map(r => {
            const RIcon = REACTION_ICON[r.kind]
            const state = reactions[r.kind] ?? { count: 0, mine: false }
            return (
              <button key={r.kind} type="button" aria-pressed={state.mine} onClick={() => onReact(item, r.kind, !state.mine)}
                aria-label={`${r.label}${state.count ? `, ${state.count}` : ''}`} title={r.label}
                className="inline-flex items-center gap-1 rounded px-2 h-7 text-[12px] data-value"
                style={{
                  border: state.mine ? '1px solid rgb(var(--rgb-blue) / 0.5)' : 'var(--border)',
                  backgroundColor: state.mine ? 'rgb(var(--rgb-blue) / 0.08)' : 'var(--color-surface)',
                  color: state.mine ? 'var(--color-blue-text)' : 'var(--color-icon)',
                }}>
                <RIcon size={13} strokeWidth={1.75} />
                {state.count > 0 && <span>{state.count}</span>}
              </button>
            )
          })}
        </div>
      </div>
    </li>
  )
}
