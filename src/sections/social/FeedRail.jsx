import { useState } from 'react'
import { CalendarDays, Trophy, UserPlus, Users } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import Avatar from '../../components/Avatar'
import MemberFriend from './MemberFriend'
import { eventWhen, memberName } from './groups'
import { splitFriends } from './friends'
import { suggestedFriends } from './suggestions'
import RideSharingCard from './RideSharingCard'
import { APP_LAYOUT } from '../../lib/native'

const muted = { color: 'var(--color-text-muted)' }
const SHOWN = 3
const SUGGESTED = 5 // then Show all

// Beside the feed: requests to answer, riders to add, what's coming up, and the way to groups,
// friends and the scoreboard. upcoming: events still to come, soonest first.
// part, for a phone, where the feed must lead: 'top' (requests and links, above it) or 'more'
// (suggestions and coming up, after its first day). Beside the feed on a wide screen, both.
export default function FeedRail({ userId, groups, friends, rosters, upcoming, onOpenEvent, onOpen, onSharing, part }) {
  const [error, setError] = useState(null)
  const [asked, setAsked] = useState([]) // suggestions added here stay listed as 'Request sent'
  const [all, setAll] = useState(false)
  const incoming = splitFriends(friends.list).incoming.length
  const riders = friends.status === 'ready'
    ? suggestedFriends(friends.testers, groups.list, rosters, friends.list.filter(f => !asked.includes(f.userId)), userId)
    : []
  const suggested = all ? riders : riders.slice(0, SUGGESTED)
  const reloadFriends = id => async () => { setAsked(a => [...a, id]); await friends.reload() }
  const top = part !== 'more' ? '' : 'hidden'
  // The app has Groups, Friends and Scoreboard as tabs (CIQ-308).
  const links = APP_LAYOUT ? 'hidden' : top
  // On a phone an empty suggestions card would only push the feed down.
  const more = part === 'top' ? 'hidden lg:block' : ''

  return (
    <div className="space-y-4">
      {incoming > 0 && (
        <section className={`card px-4 py-3 flex items-center gap-3 text-sm ${top}`} aria-label="Friend requests">
          <span className="flex-1">{incoming === 1 ? '1 friend request' : `${incoming} friend requests`}</span>
          <button type="button" className="btn-primary text-xs" onClick={() => onOpen('friends')}>Answer</button>
        </section>
      )}

      <section className={`card p-4 space-y-3 ${more}`} aria-label="Suggested friends">
        <CardHeader icon={UserPlus} title="Suggested friends" tone="grey" />
        {suggested.map(m => (
          <div key={m.userId} className="flex items-center gap-2 text-sm">
            <Avatar firstName={m.firstName} lastName={m.lastInitial} avatarUrl={m.avatarUrl} size={28} />
            <span className="flex-1 min-w-0">
              <span className="block truncate">{memberName(m)}</span>
              <span className="block text-xs truncate" style={muted}>{m.groupName ? `In ${m.groupName}` : 'Beta tester'}</span>
            </span>
            <MemberFriend member={m} friends={{ ...friends, reload: reloadFriends(m.userId) }} onError={setError} />
          </div>
        ))}
        {riders.length > SUGGESTED && (
          <button type="button" className="block text-xs underline" style={{ color: 'var(--color-blue-text)' }} onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer' : `Show all ${riders.length}`}
          </button>
        )}
        {!suggested.length && <p className="text-xs" style={muted}>Nobody to suggest yet.</p>}
        {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <button type="button" className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }} onClick={() => onOpen('friends')}>
          <UserPlus size={12} strokeWidth={1.75} aria-hidden="true" /> Invite a friend
        </button>
      </section>

      {upcoming.length > 0 && (
        <section className={`card p-4 space-y-3 ${more}`} aria-label="Coming up">
          <CardHeader icon={CalendarDays} title="Coming up" tone="grey" />
          {upcoming.slice(0, SHOWN).map(e => (
            <button key={e.id} type="button" className="block w-full text-left" onClick={() => onOpenEvent(e.id)}>
              <span className="block text-sm font-medium truncate">{e.title}</span>
              <span className="block text-xs data-value" style={muted}>{eventWhen(e.startsAt)}</span>
            </button>
          ))}
        </section>
      )}

      <div className={APP_LAYOUT ? 'hidden' : more}><RideSharingCard userId={userId} groups={groups.list} onSharing={onSharing} /></div>

      <nav className={`card px-3 py-2 lg:px-4 lg:py-3 flex flex-wrap gap-2 ${links}`} aria-label="More in Social">
        {[['groups', 'Groups', Users], ['friends', 'Friends', UserPlus], ['scoreboard', 'Scoreboard', Trophy]].map(([view, label, Icon]) => (
          <button key={view} type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" onClick={() => onOpen(view)}>
            <Icon size={14} strokeWidth={1.75} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
