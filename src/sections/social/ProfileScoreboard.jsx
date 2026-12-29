import { useState } from 'react'
import { Trophy } from 'lucide-react'
import ScoreboardOptIn from './ScoreboardOptIn'
import PointsList from './PointsList'
import useScoreboard from './useScoreboard'
import { buildScoreboard, seasonOf } from '../../lib/scoreboard'

const quiet = 'rgb(var(--rgb-white) / 0.6)'
const PLACES = { 1: '1st', 2: '2nd', 3: '3rd' }

// My points (CIQ-319): a navy board with the season's total, wins and rides that scored, then
// every ride they came from. My own points show here whether or not the scoreboard shows them.
// onOpen: to the whole scoreboard.
export default function ProfileScoreboard({ userId, onOpen }) {
  const board = useScoreboard(userId)
  const [all, setAll] = useState(false)
  const year = seasonOf(board.now)

  if (board.status === 'error') {
    return (
      <section className="card px-5 py-4 text-sm flex items-center gap-3" aria-label="Your scoreboard">
        <span style={{ color: 'var(--color-bad-text)' }}>{board.error}</span>
        <button type="button" className="btn-ghost text-xs" onClick={board.reload}>Retry</button>
      </section>
    )
  }

  // Everyone's places come from everyone's times; only my row is shown.
  const view = board.data
    ? buildScoreboard({ ...board.data, optedIn: new Set([userId]), season: all ? null : year, now: board.now })
    : null
  const mine = view?.rows[0]
  const stats = [
    { label: 'Points', value: view ? mine?.points ?? 0 : '–', big: true },
    { label: 'Wins', value: view ? mine?.wins ?? 0 : '–' },
    { label: 'Rides scored', value: view ? mine?.rides.length ?? 0 : '–' },
  ]

  return (
    <section className="card p-0 overflow-hidden" aria-label="Your scoreboard" data-testid="profile-scoreboard">
      <div className="px-5 py-4" style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
        <div className="flex items-center gap-2">
          <Trophy size={18} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--color-pink)' }} />
          <h2 className="text-base font-semibold flex-1">Your scoreboard</h2>
          <div className="flex text-xs rounded overflow-hidden" role="group" aria-label="Points from" style={{ border: '1px solid rgb(var(--rgb-white) / 0.3)' }}>
            {[[false, String(year)], [true, 'All time']].map(([value, label]) => (
              <button key={label} type="button" aria-pressed={all === value} onClick={() => setAll(value)} className="px-2.5 min-h-[32px] data-value"
                style={all === value ? { backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' } : { color: quiet }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-end gap-6 mt-3">
          {stats.map(s => (
            <div key={s.label}>
              <p className={`data-value font-semibold leading-none ${s.big ? 'text-[44px]' : 'text-[24px]'}`}>{s.value}</p>
              <p className="text-xs mt-1" style={{ color: quiet }}>{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="px-5 py-3">
        {!view ? <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>Loading your points…</p>
          : mine ? (
            <>
              <p className="label mb-1">Where your points came from</p>
              <PointsList rides={mine.rides} label="Where your points came from" />
              <p className="text-[12px] mt-2" style={{ color: 'var(--color-text-muted)' }}>
                Best finish: {PLACES[Math.min(...mine.rides.map(r => r.place))] ?? `${Math.min(...mine.rides.map(r => r.place))}th`}
              </p>
            </>
          ) : (
            <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>
              No points {all ? 'yet' : 'this season'}. Ride a group ride with scoring segments, then add your ride file on it. The ride’s top three score.
            </p>
          )}
        {view?.open.length > 0 && (
          <p className="text-[12px] mt-2" style={{ color: 'var(--color-text-muted)' }}>Still open: {view.open.map(e => e.title).join(', ')}.</p>
        )}
        {onOpen && (
          <button type="button" className="btn-ghost text-xs px-0 mt-2" style={{ color: 'var(--color-blue-text)' }} onClick={() => onOpen('scoreboard')}>
            See the whole scoreboard
          </button>
        )}
      </div>
      <div style={{ borderTop: 'var(--border)' }}><ScoreboardOptIn userId={userId} onChanged={board.reload} bare /></div>
    </section>
  )
}
