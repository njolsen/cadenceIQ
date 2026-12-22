import { useState } from 'react'
import { useLoad } from '../../hooks/useLoad'
import { useProfile } from '../../context/ProfileContext'
import { loadRideSamples } from '../../services/indoorRideApi'
import { STEP_RANGE, mergeRuns, rideInRange, stepResults } from '../../lib/ride/stepAnalysis'
import { clock } from '../../lib/ride/ride'

const SHOW = 12 // steps shown before Show all
const pct = v => `${Math.round(v * 100)}%`
// In range as a meaning colour: most of the step on target, some, or little.
const rangeColor = v => (v >= 0.8 ? 'var(--color-good-text)' : v >= 0.5 ? 'var(--color-medium-text)' : 'var(--color-bad-text)')

// A ride done in CadenceIQ, step by step (CIQ-201): each step's target against the average power
// ridden, the share of seconds in range and the time ridden, from its saved recording.
// blocks: the planned workout's blocks, for rides recorded before each second kept its step.
export default function RideSteps({ act, blocks }) {
  const { profile } = useProfile()
  const ftp = profile.ftp > 0 ? profile.ftp : null
  const [all, setAll] = useState(false)
  const rec = useLoad(act.samples_path, () => loadRideSamples(act.samples_path))
  if (rec.status === 'loading') return <p className="text-[12px] py-2" style={{ color: 'var(--color-text-muted)' }}>Loading the steps…</p>
  if (rec.status === 'error') {
    return (
      <p className="text-[12px] py-2" style={{ color: 'var(--color-bad-text)' }}>
        Couldn't load this ride's steps. <button onClick={rec.reload} className="underline">Retry</button>
      </p>
    )
  }
  const results = rec.value ? stepResults({ samples: rec.value.samples, steps: rec.value.steps, blocks, ftp }) : null
  if (!results) return null
  const rows = mergeRuns(results.steps)
  const shown = all ? rows : rows.slice(0, SHOW)
  const overall = rideInRange(results)
  const laps = results.steps.every(s => !(s.v > 0)) // a free ride (CIQ-228)
  return (
    <div className="py-3 space-y-2" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.08)' }}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="label">{laps ? 'Laps' : 'Steps'}</p>
        {overall != null && (
          <p className="text-[12px]"><span className="data-value font-semibold" style={{ color: rangeColor(overall) }}>{pct(overall)}</span> of the time in range</p>
        )}
      </div>
      <table className="w-full text-[12px]" aria-label="Steps ridden">
        <thead>
          <tr className="text-left" style={{ color: 'var(--color-text-muted)' }}>
            <th className="font-normal py-1">{laps ? 'Lap' : 'Step'}</th>
            <th className="font-normal text-right">Target</th>
            <th className="font-normal text-right">Avg</th>
            <th className="font-normal text-right">In range</th>
            <th className="font-normal text-right">Time</th>
          </tr>
        </thead>
        <tbody className="data-value">
          {shown.map((s, i) => (
            <tr key={i} style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)', color: s.state === 'skipped' ? 'var(--color-faint)' : 'var(--color-text)' }}>
              <td className="py-1">{s.v > 0 ? `${Math.round(s.v * 100)}% FTP` : `Lap ${i + 1}`}</td>
              <td className="text-right">{s.target != null ? `${s.target} W` : '—'}</td>
              <td className="text-right">{s.avgPower != null ? `${s.avgPower} W` : '—'}</td>
              <td className="text-right" style={s.inRange != null ? { color: rangeColor(s.inRange) } : undefined}>
                {s.state === 'skipped' ? 'Skipped' : s.inRange != null ? pct(s.inRange) : '—'}
              </td>
              <td className="text-right" style={s.state === 'short' ? { color: 'var(--color-medium-text)' } : undefined}>
                {clock(s.ridden)} / {clock(s.planned)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > SHOW && (
        <button onClick={() => setAll(v => !v)} className="text-[12px] text-blue-text">{all ? 'Show fewer' : `Show all ${rows.length} steps`}</button>
      )}
      {!(laps && overall == null) && <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
        In range = within {Math.round(STEP_RANGE.SHARE * 100)}% or {STEP_RANGE.MIN_W} W of the target.
        {results.approximate && ' This ride was recorded before each second kept its step, so its seconds are matched to the plan in order, at your FTP today.'}
        {!ftp && !laps && !results.approximate && results.steps.every(s => s.target == null) && ' No targets: there was no FTP when it was ridden.'}
      </p>}
    </div>
  )
}
