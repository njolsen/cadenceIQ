import { useCallback, useEffect, useState } from 'react'
import { Lock, Pencil } from 'lucide-react'
import Avatar from '../../components/Avatar'
import RaceCategoryBadges from '../../components/RaceCategoryBadges'
import { OPEN_PROFILE } from '../../components/layout/ProfileModal'
import { useProfile } from '../../context/ProfileContext'
import { toIsoDate, todayIso } from '../../lib/dates'
import { wattsPerKg } from '../../lib/rideRecords'
import { weightToDisplay, weightUnit } from '../../lib/units'
import { loadRides } from '../../services/ridesApi'
import { loadSeason, updateRace } from '../../services/seasonApi'
import ProfilePosts from './ProfilePosts'
import ProfileScoreboard from './ProfileScoreboard'
import FollowLists from './FollowLists'
import ProfileRaces from './ProfileRaces'
import RideRecords from './RideRecords'

// My profile (CIQ-55): the rider's own page. Who they are, their points and followers, what they posted (CIQ-294), their races
// and results, and their best rides. Seen only by them: groups see first name, last initial and
// photo, nothing else (followers also get what they share). social: false without an account, so there's nothing posted to show. onOpen: only the
// iPhone app passes it, for its page links (CIQ-310: the website has them once, in the feed's rail).
export default function ProfileTab({ userId, follows, events, social, onOpen, onPost }) {
  const { profile } = useProfile()
  const [races, setRaces] = useState({ list: [], status: 'loading' })
  const [rides, setRides] = useState({ list: [], status: 'loading' })

  const fetchRaces = useCallback(() => {
    loadSeason(userId)
      .then(data => setRaces({ list: data.races ?? [], status: 'ready' }))
      .catch(() => setRaces({ list: [], status: 'error' }))
  }, [userId])

  const fetchRides = useCallback(() => {
    const end = new Date()
    const start = new Date(end)
    start.setFullYear(end.getFullYear() - 2)
    loadRides(userId, toIsoDate(start), toIsoDate(end), { ftp: profile.ftp, thresholdHr: profile.thresholdHr })
      .then(data => setRides({ list: Object.values(data.byDate ?? {}).flat(), status: data.status }))
      .catch(() => setRides({ list: [], status: 'error' }))
  }, [userId, profile.ftp, profile.thresholdHr])

  useEffect(() => { fetchRaces() }, [fetchRaces])
  useEffect(() => { fetchRides() }, [fetchRides])
  const retryRaces = () => { setRaces(r => ({ ...r, status: 'loading' })); fetchRaces() }
  const retryRides = () => { setRides(r => ({ ...r, status: 'loading' })); fetchRides() }

  async function saveResult(id, result) {
    const saved = await updateRace(userId, id, { result })
    setRaces(r => ({ ...r, list: r.list.map(x => (x.id === id ? saved : x)) }))
  }

  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || 'Your name'
  const wkg = wattsPerKg(profile.ftp, profile.weight)
  const stats = [
    { label: 'FTP', value: profile.ftp ? `${profile.ftp} W` : '—' },
    { label: 'Weight', value: profile.weight ? `${weightToDisplay(profile.weight, profile.units)} ${weightUnit(profile.units)}` : '—' },
    { label: 'W/kg', value: wkg ? wkg.toFixed(2) : '—' },
  ]

  return (
    <div className="space-y-4">
      <section className="card px-5 py-4">
        <div className="flex items-start gap-4">
          <Avatar firstName={profile.firstName} lastName={profile.lastName} avatarUrl={profile.avatarUrl} size={56} />
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold leading-tight">{name}</h2>
            {profile.location && <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{profile.location}</p>}
            <RaceCategoryBadges categories={profile.raceCategories} className="mt-2" />
          </div>
          <button className="btn-ghost border-thin text-xs shrink-0 inline-flex items-center gap-1.5 min-h-[36px]" onClick={() => window.dispatchEvent(new Event(OPEN_PROFILE))}>
            <Pencil size={14} strokeWidth={1.75} aria-hidden="true" /> Edit profile
          </button>
        </div>
        <div className="grid grid-cols-3 mt-4 pt-3" style={{ borderTop: 'var(--border)' }}>
          {stats.map(s => (
            <div key={s.label}>
              <p className="label">{s.label}</p>
              <p className="readout-value">{s.value}</p>
            </div>
          ))}
        </div>
        <p className="text-xs mt-3 flex items-center gap-1.5" style={{ color: 'var(--color-text-muted)' }}>
          <Lock size={12} strokeWidth={1.75} />
          Only you see this page. Other riders see your first name, last initial and photo.
        </p>
        {onOpen && (
          <div className="flex flex-wrap gap-2 mt-3">
            {[['riders', 'Riders'], ['scoreboard', 'Scoreboard']].map(([view, label]) => (
              <button key={view} type="button" className="btn-ghost text-xs" onClick={() => onOpen(view)}>{label}</button>
            ))}
          </div>
        )}
      </section>

      {social && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <ProfileScoreboard userId={userId} onOpen={onOpen} />
          <FollowLists userId={userId} follows={follows} />
        </div>
      )}

      {social && <ProfilePosts userId={userId} events={events} onPost={onPost} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <ProfileRaces races={races.list} status={races.status} today={todayIso()} onRetry={retryRaces} onSaveResult={saveResult} />
        <RideRecords rides={rides.list} status={rides.status} units={profile.units} onRetry={retryRides} />
      </div>
    </div>
  )
}
