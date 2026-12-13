import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import GroupStart from './GroupStart'
import GroupDetail from './GroupDetail'

// Groups: the rider's groups down the side, the open one beside it; create or join below the list.
export default function GroupsTab({ userId, groups, joinCode }) {
  const [openId, setOpenId] = useState(null)
  const { list, status, error, reload } = groups

  // Open the first group once they've loaded, or the one just created / joined.
  useEffect(() => {
    if (status === 'ready' && list.length && !list.some(g => g.id === openId)) setOpenId(list[0].id)
  }, [status, list, openId])

  const opened = list.find(g => g.id === openId) ?? null
  const afterChange = gid => reload().then(() => setOpenId(gid))

  if (status === 'loading') return <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading your groups…</p>
  if (status === 'error') {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{error}</span>
        <button className="btn-ghost text-xs" onClick={reload}>Retry</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      <aside className="w-full lg:w-64 shrink-0 space-y-4">
        {list.length > 0 && (
          <div className="card p-0 overflow-hidden">
            <p className="section-title px-4 pt-3 pb-2">Your groups</p>
            <ul>
              {list.map(g => (
                <li key={g.id}>
                  <button onClick={() => setOpenId(g.id)}
                    className="w-full text-left px-4 py-2.5 text-sm flex items-center gap-2"
                    style={{
                      borderTop: 'var(--border)',
                      backgroundColor: g.id === openId ? 'rgb(var(--rgb-blue) / 0.08)' : 'transparent',
                      color: g.id === openId ? 'var(--color-blue-text)' : 'var(--color-text)',
                    }}>
                    <Users size={14} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
                    <span className="truncate flex-1">{g.name}</span>
                    {g.mine.role === 'owner' && <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>Owner</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <GroupStart initialCode={joinCode} empty={!list.length} onDone={afterChange} />
      </aside>

      <div className="flex-1 min-w-0 w-full">
        {opened
          ? <GroupDetail key={opened.id} userId={userId} group={opened} onChanged={reload} onGone={() => { setOpenId(null); reload() }} />
          : <EmptyGroups />}
      </div>
    </div>
  )
}

function EmptyGroups() {
  return (
    <div className="card px-5 py-6 text-sm space-y-2">
      <p className="section-title">Ride with your people</p>
      <p style={{ color: 'var(--color-text-muted)' }}>
        A group is your club, team or Tuesday crew. Post group rides and see who’s coming, and share the races you’re
        targeting so you can plan them together. Members see your first name, last initial and photo, and nothing
        about your rides or health.
      </p>
      <p style={{ color: 'var(--color-text-muted)' }}>Start one, or join with the code a group’s owner sent you.</p>
    </div>
  )
}
