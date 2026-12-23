import { useState } from 'react'
import { ChevronDown, ChevronRight, Trophy } from 'lucide-react'
import SocialEmpty from './SocialEmpty'
import { useLoad } from '../../hooks/useLoad'
import { loadRosters } from '../../services/socialApi'
import { loadScoreboard } from '../../services/scoreboardApi'
import { RULES, buildScoreboard, seasonOf } from '../../lib/scoreboard'
import ScoreboardOptIn from './ScoreboardOptIn'
import { memberName } from './groups'

const muted = { color: 'var(--color-text-muted)' }
const rideDay = iso => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

// Points from group rides across the rider's groups (CIQ-249), for a season or all time.
// groups: useGroups().
export default function ScoreboardTab({ userId, groups, onOpenGroups }) {
  const ids = groups.status === 'ready' ? groups.list.map(g => g.id) : []
  const key = ids.length ? `${userId}:${ids.join(',')}` : null
  const data = useLoad(key, async () => {
    const [board, rosters] = await Promise.all([loadScoreboard(), loadRosters(ids)])
    return { ...board, rosters }
  }, { keep: true })
  const [groupId, setGroupId] = useState('')
  const [now] = useState(() => Date.now())
  const [season, setSeason] = useState(String(seasonOf(now)))
  const [open, setOpen] = useState(null)

  const failed = [data, groups].find(l => l.status === 'error')
  if (failed) {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{failed.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={() => failed.reload()}>Retry</button>
      </div>
    )
  }
  if (groups.status === 'ready' && !groups.list.length) {
    return (
      <SocialEmpty icon={Trophy} title="No points yet" testId="scoreboard-empty"
        actions={onOpenGroups && <button type="button" className="btn-primary text-xs" onClick={onOpenGroups}>Start or join a group</button>}>
        <p>Points come from timed segments on group rides. The scoreboard is off until you turn it on for a group.</p>
      </SocialEmpty>
    )
  }
  if (!data.value) return <p className="text-sm" style={muted}>Loading the scoreboard…</p>

  const board = buildScoreboard({ ...data.value, groupId: groupId || null, season: season === 'all' ? null : Number(season), now })
  const names = new Map(Object.values(data.value.rosters).flat().map(m => [m.userId, m.userId === userId ? 'You' : memberName(m)]))
  const groupNames = new Map(groups.list.map(g => [g.id, g.name]))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <label className="label">Group
          <select className="block mt-1 text-sm border-thin rounded px-2 py-1.5 bg-white" value={groupId} onChange={e => setGroupId(e.target.value)}>
            <option value="">All my groups</option>
            {groups.list.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label className="label">Season
          <select className="block mt-1 text-sm border-thin rounded px-2 py-1.5 bg-white" value={season} onChange={e => setSeason(e.target.value)}>
            {board.seasons.map(y => <option key={y} value={y}>{y}</option>)}
            <option value="all">All time</option>
          </select>
        </label>
      </div>

      <section className="card p-0 overflow-hidden" aria-label="Scoreboard">
        {board.rows.length === 0 ? (
          <p className="px-5 py-6 text-sm" style={muted}>
            No points yet. They come from finished group rides, for riders who turn on their scoreboard below.
          </p>
        ) : (
          <ol>
            {board.rows.map(r => (
              <li key={r.userId} style={{ borderTop: 'var(--border)' }}>
                <button type="button" className="w-full px-5 py-2.5 flex items-center gap-3 text-left" aria-expanded={open === r.userId}
                  onClick={() => setOpen(open === r.userId ? null : r.userId)}>
                  <span className="w-6 data-value">{r.place}</span>
                  <span className={`flex-1 text-sm ${r.userId === userId ? 'font-semibold' : ''}`}>{names.get(r.userId) ?? 'Rider'}</span>
                  <span className="text-[12px] data-value" style={muted}>{r.wins} win{r.wins === 1 ? '' : 's'}</span>
                  <span className="data-value text-lg w-12 text-right">{r.points}</span>
                  {open === r.userId ? <ChevronDown size={14} strokeWidth={1.75} /> : <ChevronRight size={14} strokeWidth={1.75} />}
                </button>
                {open === r.userId && (
                  <ul className="px-5 pb-3 pl-14 space-y-1" aria-label={`Where ${names.get(r.userId) ?? 'their'} points came from`}>
                    {r.rides.map(ride => (
                      <li key={ride.eventId} className="flex gap-2 text-[13px]">
                        <span className="flex-1 min-w-0">{ride.title}
                          <span className="data-value" style={muted}> · {[groupNames.get(ride.groupId), rideDay(ride.startsAt), `place ${ride.place}`].filter(Boolean).join(' · ')}</span>
                        </span>
                        <span className="data-value">+{ride.points}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
      {board.open.length > 0 && (
        <p className="text-[12px]" style={muted}>Not counted yet, still open: {board.open.map(e => e.title).join(', ')}.</p>
      )}

      <ScoreboardOptIn userId={userId} groups={groups.list} optedIn={data.value.optedIn} onChanged={data.reload} />

      <section className="card px-5 py-4">
        <p className="section-title">How points work</p>
        <ul className="mt-2 space-y-1 text-sm" style={muted}>
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
      </section>
    </div>
  )
}
