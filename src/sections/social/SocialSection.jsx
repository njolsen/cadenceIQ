import { useEffect, useEffectEvent, useState } from 'react'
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
import { ArrowLeft, ChevronRight, Settings2, Users } from 'lucide-react'
import useFriends from './useFriends'
import useGroups from './useGroups'
import GroupInvites from './GroupInvites'
import { joinCodeFromSearch, eventsSince } from './groups'
import useEvents from './useEvents'
import { friendCodeFromSearch, invitesLabel, requestsLabel, splitFriends } from './friends'
import useFriendRequests from '../../hooks/useFriendRequests'
import PageHero from '../../components/PageHero'
import CountBadge from '../../components/CountBadge'
import useQuestionsWaiting from '../../hooks/useQuestionsWaiting'
import { waitingLabel } from './deals/questions'
import { APP_LAYOUT } from '../../lib/native'
import BottomSheet from '../../components/BottomSheet'
import RideSharing from './RideSharing'
import { KINDS, OPEN_SOCIAL_CREATE } from './socialCreate'

// Social (CIQ-55). The feed is home (CIQ-294): rides (CIQ-125), events and deals are posted and
// read there, and My profile holds the rider's own. Friends (CIQ-253), groups and the group-ride
// scoreboard (CIQ-249) open from the feed. Riders see each other only as friends or inside a group,
// and only first name, last initial, photo, events, answers, races they chose to share and the
// rides they chose to share, with what they chose to show (CIQ-125). Deals (CIQ-275) can also go
// to every signed-in rider. No health data unless they turn heart rate on.
const TABS = ['Feed', 'My profile']
const VIEWS = { friends: 'Friends', groups: 'Groups', scoreboard: 'Scoreboard' }
// The app (CIQ-308): every page is a tab, and posting is in the top bar's + menu.
const APP_TABS = ['Feed', 'Groups', 'Friends', 'Scoreboard', 'Profile']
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
  const start = joinCode ? 'Groups' : friendCode ? 'Friends' : null
  const [tab, setTab] = useState(APP_LAYOUT && start ? start : 'Feed')
  const [view, setView] = useState(APP_LAYOUT ? null : start)
  const [creating, setCreating] = useState(false) // the app's Create sheet
  const [kind, setKind] = useState(null)          // what it picked to post
  const [sharing, setSharing] = useState(false)   // Ride sharing, from the app's Profile tab
  const groups = useGroups(userId)
  const friends = useFriends(userId)
  const waiting = useQuestionsWaiting(userId) // on My profile's tab (CIQ-295)
  const [joined, setJoined] = useState(null)  // the group just joined from an invitation
  // A request that arrives while Social is open shows without a reload (CIQ-315).
  const asking = useFriendRequests(userId)
  const reloadFriends = useEffectEvent(() => friends.reload())
  useEffect(() => { if (asking.key) reloadFriends() }, [asking.key])
  // Events from friends and groups, loaded once for the header, the feed and My profile (CIQ-270).
  const events = useEvents(groups)
  const [now] = useState(() => Date.now())
  // 'profile', or one of the pages that open from the feed.
  const open = where => {
    if (APP_LAYOUT) setTab(where === 'profile' ? 'Profile' : VIEWS[where] ?? 'Feed')
    else {
      setView(VIEWS[where] ?? null)
      if (where === 'profile') setTab('My profile')
    }
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!APP_LAYOUT) return undefined
    const show = () => setCreating(true)
    window.addEventListener(OPEN_SOCIAL_CREATE, show)
    return () => window.removeEventListener(OPEN_SOCIAL_CREATE, show)
  }, [])
  const create = key => {
    setCreating(false)
    setSharing(false)
    setTab('Feed')
    setKind(key)
    window.scrollTo(0, 0)
  }
  const shown = view ?? tab
  const invited = <GroupInvites userId={userId} invites={asking.invites}
    onJoined={async gid => { await groups.reload(); setJoined(gid); open('groups') }} />
  // The header's numbers; a dash until a load finishes, never a made-up number (CIQ-296).
  const upcoming = events.data ? events.data.events.filter(e => e.startsAt >= eventsSince(now)).length : null
  const loaded = friends.status !== 'loading' && friends.status !== 'idle'
  // The app keeps its chips (CIQ-308).
  const requests = friends.status === 'ready' ? splitFriends(friends.list).incoming.length : null
  const chips = loaded ? [
    { label: 'Requests', value: requests, tone: requests ? 'var(--color-medium)' : undefined },
    { label: 'Coming up', value: upcoming },
    { label: 'To answer', value: waiting, tone: waiting ? 'var(--color-medium)' : undefined },
  ] : null
  // The website's header counts each thing once (CIQ-310): friend requests are in the feed's side
  // card with its Answer button. A zero reads quiet; white is the count that needs you, never yellow.
  const quiet = 'rgb(var(--rgb-white) / 0.55)'
  const tiles = loaded ? [
    { label: 'Coming up', value: upcoming, tone: upcoming === 0 ? quiet : undefined },
    { label: 'To answer', value: waiting, tone: waiting === 0 ? quiet : undefined },
  ] : null

  // …/social?ride=<id> is one ride's page (CIQ-248), so Back returns to the feed.
  const rideId = new URLSearchParams(location.search).get('ride')

  useEffect(() => {
    if (joinCode || friendCode) navigate('/social', { replace: true })
  }, [joinCode, friendCode, navigate])

  return (
    <div style={{ backgroundColor: 'var(--color-bg)', minHeight: '100%' }}>
      <div className={`max-w-5xl mx-auto ${APP_LAYOUT ? 'px-3 py-3' : 'px-4 sm:px-6 pt-5 pb-16'}`}>
        {rideId && socialAvailable(userId) ? <RidePage key={rideId} rideId={rideId} onBack={() => navigate('/social')} /> : APP_LAYOUT ? (
        <>
          <h1 className="sr-only">Social</h1>
          {socialAvailable(userId) && <CountChips tiles={chips} />}
          <div className="flex gap-4 mb-3 overflow-x-auto" role="tablist" aria-label="Social" style={{ borderBottom: 'var(--border)' }}>
            {APP_TABS.map(t => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setSharing(false) }}
                aria-label={t === 'Profile' && waiting ? `${t}, ${waitingLabel(waiting)}`
                  : t === 'Friends' && asking.count ? `${t}, ${requestsLabel(asking.count)}`
                  : t === 'Groups' && asking.invites.length ? `${t}, ${invitesLabel(asking.invites.length)}` : undefined}
                className={`tab-pill whitespace-nowrap -mb-px inline-flex items-center ${tab === t ? 'active' : ''}`}>
                {t}{t === 'Profile' && <CountBadge count={waiting} testId="profile-questions-waiting" />}
                {t === 'Friends' && <CountBadge count={asking.count} testId="friends-requests-waiting" />}
                {t === 'Groups' && <CountBadge count={asking.invites.length} testId="group-invites-waiting" />}
              </button>
            ))}
          </div>
          {(tab === 'Feed' || tab === 'Groups') && invited}
          {!socialAvailable(userId) ? (tab === 'Profile' ? <ProfileTab userId={userId} groups={groups} /> : <SignedOut />)
            : tab === 'Friends' ? <FriendsTab userId={userId} friends={friends} inviteCode={friendCode} onInviteDone={() => setFriendCode(null)} />
            : tab === 'Groups' ? <GroupsTab key={joined ?? 'groups'} startId={joined} userId={userId} groups={groups} joinCode={joinCode} friends={friends} />
            : tab === 'Scoreboard' ? <ScoreboardTab userId={userId} groups={groups} onOpenGroups={() => open('groups')} />
            : tab === 'Profile' ? (sharing
              ? (groups.status === 'ready'
                ? <RideSharing userId={userId} groups={groups} onDone={() => setSharing(false)} />
                : <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading your groups…</p>)
              : (
                <div className="space-y-4">
                  <button type="button" data-testid="ride-sharing-row" onClick={() => setSharing(true)}
                    className="card w-full px-4 py-3 flex items-center gap-3 text-left">
                    <Settings2 size={16} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-text-muted)' }} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold">Ride sharing</span>
                      <span className="block text-xs" style={{ color: 'var(--color-text-muted)' }}>Who sees your rides in the feed</span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" style={{ color: 'var(--color-text-muted)' }} />
                  </button>
                  <ProfileTab userId={userId} groups={groups} events={events} social onOpen={open} />
                </div>
              ))
            : <FeedTab userId={userId} groups={groups} friends={friends} events={events} onOpen={open} kind={kind} onKind={setKind} />}
          {creating && <CreateSheet onPick={create} onClose={() => setCreating(false)} />}
        </>
        ) : (
        <>
        {/* A page that opens from the feed has no big header or counts, only where you are and the way back (CIQ-310). */}
        {view ? <h1 className="sr-only">Social</h1> : (
          <PageHero testId="social-hero" summaryTestId="social-hint" eyebrow="Your riding circle" title="Social"
            summary={HINTS[shown]} tileCount={2} loading={socialAvailable(userId) && !tiles}
            tiles={socialAvailable(userId) ? tiles : null} />
        )}
        {view ? (
          <div className="flex items-center gap-3 mb-4">
            <button type="button" className="btn-ghost text-sm font-medium inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px]" onClick={() => setView(null)}>
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" /> {tab === 'Feed' ? 'Back to the feed' : 'Back to my profile'}
            </button>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold leading-tight">{view}</h2>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)' }} data-testid="social-hint">{HINTS[view]}</p>
            </div>
          </div>
        ) : (
          <div className="flex gap-4 mb-5" role="tablist" aria-label="Social" style={{ borderBottom: 'var(--border)' }}>
            {TABS.map(t => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setKind(null) }}
                aria-label={t === 'My profile' && waiting ? `${t}, ${waitingLabel(waiting)}` : undefined}
                className={`tab-pill whitespace-nowrap -mb-px inline-flex items-center ${tab === t ? 'active' : ''}`}>
                {t}{t === 'My profile' && <CountBadge count={waiting} testId="profile-questions-waiting" />}
              </button>
            ))}
          </div>
        )}

        {(shown === 'Feed' || shown === 'Groups') && invited}
        {!socialAvailable(userId) ? (shown === 'My profile' ? <ProfileTab userId={userId} groups={groups} /> : <SignedOut />)
          : view === 'Friends' ? <FriendsTab userId={userId} friends={friends} inviteCode={friendCode} onInviteDone={() => setFriendCode(null)} />
          : view === 'Groups' ? <GroupsTab key={joined ?? 'groups'} startId={joined} userId={userId} groups={groups} joinCode={joinCode} friends={friends} />
          : view === 'Scoreboard' ? <ScoreboardTab userId={userId} groups={groups} onOpenGroups={() => open('groups')} />
          : tab === 'My profile' ? <ProfileTab userId={userId} groups={groups} events={events} social onPost={k => { setKind(k); setTab('Feed') }} />
          : <FeedTab userId={userId} groups={groups} friends={friends} events={events} onOpen={open} kind={kind} onKind={setKind} />}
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

// The app's numbers under the top bar (CIQ-308): requests, coming up, to answer, as chips.
function CountChips({ tiles }) {
  return (
    <div className="flex gap-2 mb-3 overflow-x-auto" data-testid="social-chips">
      {(tiles ?? [{ label: 'Requests' }, { label: 'Coming up' }, { label: 'To answer' }]).map(t => (
        <span key={t.label} className="shrink-0 rounded-full px-3 py-1 text-xs whitespace-nowrap"
          style={{ border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text-muted)' }}>
          <span className="data-value font-semibold" style={{ color: t.tone ?? 'var(--color-text)' }}>{t.value ?? '–'}</span>{' '}
          {t.value === 1 ? t.label.toLowerCase().replace(/s$/, '') : t.label.toLowerCase()}
        </span>
      ))}
    </div>
  )
}

// The app's + menu (CIQ-308): what can be posted, and where ride sharing went.
function CreateSheet({ onPick, onClose }) {
  return (
    <BottomSheet title="Create" onClose={onClose} testId="social-create-sheet">
      <div className="space-y-1">
        {KINDS.map(k => (
          <button key={k.key} type="button" onClick={() => onPick(k.key)}
            className="w-full flex items-center gap-3 rounded-lg px-3 py-3 text-left text-[15px] font-medium"
            style={{ border: 'var(--border)', color: 'var(--color-text)' }}>
            <k.Icon size={18} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-blue-text)' }} /> {k.label}
          </button>
        ))}
      </div>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Who sees your rides: Profile › Ride sharing</p>
    </BottomSheet>
  )
}
