import { useState } from 'react'
import { ChevronDown, ChevronRight, Trophy } from 'lucide-react'
import SocialEmpty from './SocialEmpty'
import PointsList from './PointsList'
import ScoreboardOptIn from './ScoreboardOptIn'
import useScoreboard from './useScoreboard'
import { RULES, buildScoreboard, seasonOf } from '../../lib/scoreboard'
import { memberName } from './events'

const muted = { color: 'var(--color-text-muted)' }

// Points from scored group rides (CIQ-249), for a season or all time: the riders on the events
// this rider can see who turned their scoreboard on.
export default function ScoreboardTab({ userId }) {
  const board = useScoreboard(userId)
  const [season, setSeason] = useState(() => String(seasonOf(Date.now())))
  const [open, setOpen] = useState(null)

  if (board.status === 'error') {
    return (
      <div className="card px-5 py-4 text-sm flex items-center gap-3">
        <span style={{ color: 'var(--color-bad-text)' }}>{board.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={board.reload}>Retry</button>
      </div>
    )
  }
  if (!board.data) return <p className="text-sm" style={muted}>Loading the scoreboard…</p>

  const view = buildScoreboard({ ...board.data, season: season === 'all' ? null : Number(season), now: board.now })
  const name = id => (id === userId ? 'You' : memberName(board.data.riders.get(id)))

  return (
    <div className="space-y-4">
      <label className="label block">Season
        <select className="block mt-1 text-sm border-thin rounded px-2 py-1.5 bg-white" value={season} onChange={e => setSeason(e.target.value)}>
          {view.seasons.map(y => <option key={y} value={y}>{y}</option>)}
          <option value="all">All time</option>
        </select>
      </label>

      {view.rows.length === 0 ? (
        <SocialEmpty icon={Trophy} title="No points yet" testId="scoreboard-empty">
          <p>Points come from finished group rides with scoring segments, for riders who turn their scoreboard on below.</p>
        </SocialEmpty>
      ) : (
        <section className="card p-0 overflow-hidden" aria-label="Scoreboard">
          <ol>
            {view.rows.map(r => (
              <li key={r.userId} style={{ borderTop: 'var(--border)' }}>
                <button type="button" className="w-full px-5 py-2.5 flex items-center gap-3 text-left" aria-expanded={open === r.userId}
                  onClick={() => setOpen(open === r.userId ? null : r.userId)}>
                  <span className="w-6 data-value">{r.place}</span>
                  <span className={`flex-1 text-sm ${r.userId === userId ? 'font-semibold' : ''}`}>{name(r.userId)}</span>
                  <span className="text-[12px] data-value" style={muted}>{r.wins} win{r.wins === 1 ? '' : 's'}</span>
                  <span className="data-value text-lg w-12 text-right">{r.points}</span>
                  {open === r.userId ? <ChevronDown size={14} strokeWidth={1.75} /> : <ChevronRight size={14} strokeWidth={1.75} />}
                </button>
                {open === r.userId && <PointsList rides={r.rides} label={`Where ${name(r.userId)} got points`} className="px-5 pb-3 pl-14" />}
              </li>
            ))}
          </ol>
        </section>
      )}
      {view.open.length > 0 && (
        <p className="text-[12px]" style={muted}>Not counted yet, still open: {view.open.map(e => e.title).join(', ')}.</p>
      )}

      <ScoreboardOptIn userId={userId} onChanged={board.reload} />

      <section className="card px-5 py-4">
        <p className="section-title">How points work</p>
        <ul className="mt-2 space-y-1 text-sm" style={muted}>
          {RULES.map(rule => <li key={rule}>{rule}</li>)}
        </ul>
      </section>
    </div>
  )
}
