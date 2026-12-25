import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { socialAvailable } from '../../services/socialApi'
import GroupsTab from './GroupsTab'
import FeedTab from './FeedTab'
import RidePage from './RidePage'
import ProfileTab from './ProfileTab'
import ScoreboardTab from './ScoreboardTab'
import FriendsTab from './FriendsTab'
import SocialEmpty from './SocialEmpty'
import { ArrowLeft, Users } from 'lucide-react'
import useFriends from './useFriends'
import useGroups from './useGroups'
import { joinCodeFromSearch } from './groups'
import { friendCodeFromSearch } from './friends'
import CountBadge from '../../components/CountBadge'
import useQuestionsWaiting from '../../hooks/useQuestionsWaiting'
import { waitingLabel } from './deals/questions'

// Social (CIQ-55). The feed is home (CIQ-294): rides (CIQ-125), events and deals are posted and
// read there, and My profile holds the rider's own. Friends (CIQ-253), groups and the group-ride
// scoreboard (CIQ-249) open from the feed. Riders see each other only as friends or inside a group,
// and only first name, last initial, photo, events, answers, races they chose to share and the
// rides they chose to share, with what they chose to show (CIQ-125). Deals (CIQ-275) can also go
// to every signed-in rider. No health data unless they turn heart rate on.
const TABS = ['Feed', 'My profile']
const VIEWS = { friends: 'Friends', groups: 'Groups', scoreboard: 'Scoreboard' }
// The header's line (CIQ-260): what's on screen, in one sentence.
const HINTS = {
  Feed: 'Rides, events and deals from you, your groups and your friends.',
  'My profile': 'Your posts, races, results and best rides.',
  Friends: 'People you ride with, outside a group.',
  Groups: 'Your club, team or crew: its rides, members and shared races.',
  Scoreboard: 'Points from group rides, for riders who turned it on.',
}

export default function SocialSection() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const location = useLocation()
  const navigate = useNavigate()
  // An invite link (…/social?join=<code>) opens Groups with the code filled in, then leaves the address.
  const [joinCode] = useState(() => joinCodeFromSearch(location.search))
  const [friendCode, setFriendCode] = useState(() => friendCodeFromSearch(location.search))
  const [tab, setTab] = useState('Feed')
  const [view, setView] = useState(joinCode ? 'Groups' : friendCode ? 'Friends' : null)
  const groups = useGroups(userId)
  const friends = useFriends(userId)
  const waiting = useQuestionsWaiting(userId) // on My profile's tab (CIQ-295)
  // 'profile', or one of the pages that open from the feed.
  const open = where => {
    setView(VIEWS[where] ?? null)
    if (where === 'profile') setTab('My profile')
    window.scrollTo(0, 0)
  }
  const shown = view ?? tab

  // …/social?ride=<id> is one ride's page (CIQ-248), so Back returns to the feed.
  const rideId = new URLSearchParams(location.search).get('ride')

  useEffect(() => {
    if (joinCode || friendCode) navigate('/social', { replace: true })
  }, [joinCode, friendCode, navigate])

  return (
    <div style={{ backgroundColor: 'var(--color-bg)', minHeight: '100%' }}>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5">
        {rideId && socialAvailable(userId) ? <RidePage key={rideId} rideId={rideId} onBack={() => navigate('/social')} /> : (
        <>
        <header className="mb-4">
          <h1 className="text-2xl font-semibold">Social</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }} data-testid="social-hint">{HINTS[shown]}</p>
        </header>
        {view ? (
          <div className="flex items-center gap-3 mb-4">
            <button type="button" className="btn-ghost text-xs inline-flex items-center gap-1 min-h-[36px]" onClick={() => setView(null)}>
              <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" /> {tab === 'Feed' ? 'Back to the feed' : 'Back to my profile'}
            </button>
            <h2 className="text-lg font-semibold">{view}</h2>
          </div>
        ) : (
          <div className="flex gap-4 mb-5" role="tablist" aria-label="Social" style={{ borderBottom: 'var(--border)' }}>
            {TABS.map(t => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                aria-label={t === 'My profile' && waiting ? `${t}, ${waitingLabel(waiting)}` : undefined}
                className={`tab-pill whitespace-nowrap -mb-px inline-flex items-center ${tab === t ? 'active' : ''}`}>
                {t}{t === 'My profile' && <CountBadge count={waiting} testId="profile-questions-waiting" />}
              </button>
            ))}
          </div>
        )}

        {!socialAvailable(userId) ? (shown === 'My profile' ? <ProfileTab userId={userId} groups={groups} /> : <SignedOut />)
          : view === 'Friends' ? <FriendsTab userId={userId} friends={friends} inviteCode={friendCode} onInviteDone={() => setFriendCode(null)} />
          : view === 'Groups' ? <GroupsTab userId={userId} groups={groups} joinCode={joinCode} friends={friends} />
          : view === 'Scoreboard' ? <ScoreboardTab userId={userId} groups={groups} onOpenGroups={() => open('groups')} />
          : tab === 'My profile' ? <ProfileTab userId={userId} groups={groups} social onOpen={open} />
          : <FeedTab userId={userId} groups={groups} friends={friends} onOpen={open} />}
        </>
        )}
      </div>
    </div>
  )
}

function SignedOut() {
  return (
    <SocialEmpty icon={Users} title="Sign in to ride with others">
      <p>Friends, groups and events need an account, so there’s someone to share them with. Sign in on the hosted app to use them.</p>
    </SocialEmpty>
  )
}
