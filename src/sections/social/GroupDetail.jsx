import { useCallback, useEffect, useState } from 'react'
import { loadGroup } from '../../services/socialApi'
import GroupHeader from './GroupHeader'
import GroupEvents from './GroupEvents'
import PastRides from './PastRides'
import GroupMembers from './GroupMembers'
import TeamRaces from './TeamRaces'
import InviteFriends from './InviteFriends'
import { eventsSince } from './groups'

// One group: header (invite code, sharing, leave / delete), inviting friends, events, team race plans, members.
export default function GroupDetail({ userId, group, friends, onChanged, onGone }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  const reload = useCallback(() => {
    return loadGroup(group.id, eventsSince())
      .then(d => { setError(null); setData(d) })
      .catch(err => setError(err.message))
  }, [group.id])

  useEffect(() => { reload() }, [reload])

  const isOwner = group.mine.role === 'owner'

  return (
    <div className="space-y-4">
      <GroupHeader userId={userId} group={group} isOwner={isOwner} memberCount={data?.members.length}
        onChanged={() => Promise.all([onChanged(), reload()])} onGone={onGone} />

      {error && (
        <div className="card px-5 py-4 text-sm flex items-center gap-3">
          <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>
          <button className="btn-ghost text-xs" onClick={() => { setError(null); reload() }}>Retry</button>
        </div>
      )}
      {!data && !error && <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading the group…</p>}

      {data && (
        <>
          <InviteFriends userId={userId} groupId={group.id} members={data.members} friends={friends} />
          <GroupEvents userId={userId} groupId={group.id} isOwner={isOwner} events={data.events}
            members={data.members} onChanged={reload} />
          <PastRides userId={userId} groupId={group.id} isOwner={isOwner} members={data.members} />
          <TeamRaces userId={userId} races={data.races} members={data.members} sharing={group.mine.shareRaces} />
          <GroupMembers userId={userId} groupId={group.id} isOwner={isOwner} members={data.members}
            friends={friends} onChanged={reload} />
        </>
      )}
    </div>
  )
}
