import { useState } from 'react'
import { CalendarDays, MapPinned, Trophy, UserPlus } from 'lucide-react'
import CardHeader from '../../components/CardHeader'
import Avatar from '../../components/Avatar'
import FollowButton from './FollowButton'
import { eventWhen, memberName } from './events'
import { splitFollows } from './follows'
import { suggestedRiders } from './suggestions'
import RideSharingCard from './RideSharingCard'
import { APP_LAYOUT } from '../../lib/native'

const muted = { color: 'var(--color-text-muted)' }
const SHOWN = 3
const SUGGESTED = 5 // then Show all

// Beside the feed: follow requests to approve, riders to follow, what's coming up, and the way to
// Find events, Riders and the scoreboard. upcoming: events still to come, soonest first.
// part, for a phone, where the feed must lead: 'top' (requests and links, above it) or 'more'
// (suggestions and coming up, after its first day). Beside the feed on a wide screen, both.
export default function FeedRail({ userId, follows, upcoming, onOpenEvent, onOpen, onSharing, part }) {
  const [error, setError] = useState(null)
  const [asked, setAsked] = useState([]) // suggestions followed here stay listed as 'Requested'
  const [all, setAll] = useState(false)
  const incoming = splitFollows(follows.list).requests.length
  const riders = follows.status === 'ready'
    ? suggestedRiders(follows.testers, follows.list.filter(f => !asked.includes(f.userId) || f.follower === 'accepted'), userId)
    : []
  const suggested = all ? riders : riders.slice(0, SUGGESTED)
  const reloadFollows = id => async () => { setAsked(a => [...a, id]); await follows.reload() }
  const top = part !== 'more' ? '' : 'hidden'
  // The app has Riders and Scoreboard as tabs (CIQ-308).
  const links = APP_LAYOUT ? 'hidden' : top
  // On a phone an empty suggestions card would only push the feed down.
  const more = part === 'top' ? 'hidden lg:block' : ''

  return (
    <div className="space-y-4">
      {incoming > 0 && (
        <section className={`card px-4 py-3 flex items-center gap-3 text-sm ${top}`} aria-label="Follow requests">
          <span className="flex-1">{incoming === 1 ? '1 follow request' : `${incoming} follow requests`}</span>
          <button type="button" className="btn-primary text-xs" onClick={() => onOpen('riders')}>Answer</button>
        </section>
      )}

      <section className={`card p-4 space-y-3 ${more}`} aria-label="Riders to follow">
        <CardHeader icon={UserPlus} title="Riders to follow" tone="grey" />
        {suggested.map(m => (
          <div key={m.userId} className="flex items-center gap-2 text-sm">
            <Avatar firstName={m.firstName} lastName={m.lastInitial} avatarUrl={m.avatarUrl} size={28} />
            <span className="flex-1 min-w-0">
              <span className="block truncate">{memberName(m)}</span>
              <span className="block text-xs truncate" style={muted}>{m.followsYou ? 'Follows you' : 'Beta tester'}</span>
            </span>
            <FollowButton rider={m} userId={userId} follows={{ ...follows, reload: reloadFollows(m.userId) }} onError={setError} />
          </div>
        ))}
        {riders.length > SUGGESTED && (
          <button type="button" className="block text-xs underline" style={{ color: 'var(--color-blue-text)' }} onClick={() => setAll(a => !a)}>
            {all ? 'Show fewer' : `Show all ${riders.length}`}
          </button>
        )}
        {!suggested.length && <p className="text-xs" style={muted}>Nobody to suggest yet.</p>}
        {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
        <button type="button" className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--color-blue-text)' }} onClick={() => onOpen('riders')}>
          <UserPlus size={12} strokeWidth={1.75} aria-hidden="true" /> Invite a rider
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

      <div className={APP_LAYOUT ? 'hidden' : more}><RideSharingCard userId={userId} onSharing={onSharing} /></div>

      <nav className={`card px-3 py-2 lg:px-4 lg:py-3 flex flex-wrap gap-2 ${links}`} aria-label="More in Social">
        {[['events', 'Find events', MapPinned], ['riders', 'Riders', UserPlus], ['scoreboard', 'Scoreboard', Trophy]].map(([view, label, Icon]) => (
          <button key={view} type="button" className="btn-ghost text-xs inline-flex items-center gap-1.5 min-h-[36px]" onClick={() => onOpen(view)}>
            <Icon size={14} strokeWidth={1.75} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
