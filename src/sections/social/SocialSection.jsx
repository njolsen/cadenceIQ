import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { socialAvailable } from '../../services/socialApi'
import GroupsTab from './GroupsTab'
import EventsTab from './EventsTab'
import FeedTab from './FeedTab'
import RidePage from './RidePage'
import ProfileTab from './ProfileTab'
import ScoreboardTab from './ScoreboardTab'
import FriendsTab from './FriendsTab'
import DealsTab from './deals/DealsTab'
import SocialEmpty from './SocialEmpty'
import { Users } from 'lucide-react'
import useFriends from './useFriends'
import useGroups from './useGroups'
import { joinCodeFromSearch } from './groups'
import { friendCodeFromSearch, splitFriends } from './friends'

// Social (CIQ-55): the feed of groups' and friends' rides (CIQ-125) and group events (CIQ-194), friends (CIQ-253), groups, their events, the group-ride scoreboard (CIQ-249) and shared race
// plans, and the rider's own profile. Riders see each other only as friends or inside a group, and only first
// name, last initial, photo, events, answers, races they chose to share and the rides they chose to
// share, with what they chose to show (CIQ-125). Deals (CIQ-275) can also go to every signed-in rider. No health data unless they turn heart rate on.
const TABS = ['Feed', 'Friends', 'Groups', 'Events', 'Deals', 'Scoreboard', 'My profile']
// The header's line for each tab (CIQ-260): what the tab is, in one sentence.
const TAB_HINTS = {
  Feed: 'Rides from you, your groups and your friends.',
  Friends: 'People you ride with, outside a group.',
  Groups: 'Your club, team or crew: its rides, members and shared races.',
  Events: 'Races and rides coming up, from your friends and groups.',
  Deals: 'Good prices your friends found, and bikes and parts riders are selling.',
  Scoreboard: 'Points from group rides, for riders who turned it on.',
  'My profile': 'Your races, results and best rides.',
}

export default function SocialSection() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const location = useLocation()
  const navigate = useNavigate()
  // An invite link (…/social?join=<code>) opens Groups with the code filled in, then leaves the address.
  const [joinCode] = useState(() => joinCodeFromSearch(location.search))
  const [friendCode, setFriendCode] = useState(() => friendCodeFromSearch(location.search))
  const [tab, setTab] = useState(joinCode ? 'Groups' : friendCode ? 'Friends' : 'Feed')
  const groups = useGroups(userId)
  const friends = useFriends(userId)
  const waiting = splitFriends(friends.list).incoming.length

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
          <p className="text-sm mt-1" style={{ color: 'var(--color-text-muted)' }} data-testid="social-hint">{TAB_HINTS[tab]}</p>
        </header>
        <div className="flex gap-3 sm:gap-4 mb-5 overflow-x-auto" role="tablist" aria-label="Social" style={{ borderBottom: 'var(--border)' }}>
          {TABS.map(t => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`tab-pill inline-flex items-center whitespace-nowrap -mb-px ${tab === t ? 'active' : ''}`}>
              {t}
              {t === 'Friends' && waiting > 0 && (
                <span className="data-value ml-1.5 text-[11px] leading-4 px-1.5 rounded-full" aria-label={`${waiting} friend requests`}
                  style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>{waiting}</span>
              )}
            </button>
          ))}
        </div>

        {tab === 'My profile' ? <ProfileTab userId={userId} />
          : !socialAvailable(userId) ? <SignedOut />
          : tab === 'Friends' ? <FriendsTab userId={userId} friends={friends} inviteCode={friendCode} onInviteDone={() => setFriendCode(null)} />
          : tab === 'Feed' ? <FeedTab userId={userId} groups={groups} onOpenGroups={() => setTab('Groups')} onOpenFriends={() => setTab('Friends')} />
          : tab === 'Groups' ? <GroupsTab userId={userId} groups={groups} joinCode={joinCode} friends={friends} />
          : tab === 'Deals' ? <DealsTab userId={userId} onOpenFriends={() => setTab('Friends')} />
          : tab === 'Scoreboard' ? <ScoreboardTab userId={userId} groups={groups} onOpenGroups={() => setTab('Groups')} />
          : <EventsTab userId={userId} groups={groups} />}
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
