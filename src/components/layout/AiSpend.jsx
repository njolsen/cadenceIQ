import { useEffect, useState } from 'react'
import { loadCoachSpend } from '../../services/testersApi'
import { spendRows, dollars, handoverLine, tierRows, peakModelsLine } from '../../lib/aiSpend'

const muted = { color: 'var(--color-text-muted)' }
const bad = { color: 'var(--color-bad-text)' }

// The owner's view of AI spend (CIQ-151), in the Beta testers card: this month's calls and cost
// for each AI job, the model and effort each runs on, and how much of the prompt came from the
// cache; for the chat, how often a question was handed to the bigger model (CIQ-153); Peak's own
// models and the spend per plan, riders and cost per rider (CIQ-160). Reads only coach_usage's counts; no questions, answers or rider data.
export default function AiSpend() {
  const [state, setState] = useState({ status: 'loading', data: null, error: null })

  useEffect(() => {
    let current = true
    loadCoachSpend()
      .then(data => { if (current) setState({ status: 'ready', data, error: null }) })
      .catch(err => { if (current) setState({ status: 'error', data: null, error: err.message }) })
    return () => { current = false }
  }, [])

  const d = state.data
  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }} aria-label="AI spend this month">
      <p className="text-[12px] font-semibold">AI spend this month</p>
      {state.status === 'loading' && <p className="text-[11px] mt-0.5" style={muted}>Loading…</p>}
      {state.status === 'error' && <p className="text-[11px] mt-0.5" style={bad}>{state.error}</p>}
      {d && (
        <>
          <p className="text-[11px] mt-0.5" style={muted}>
            {d.enabled ? 'Coach on' : 'Coach off'} · <span className="data-value">{dollars(d.spentUsd)}</span> of{' '}
            <span className="data-value">{dollars(d.monthlyLimitUsd)}</span> limit
          </p>
          <table className="w-full mt-1.5 text-[11px]">
            <thead>
              <tr style={muted}>
                <th className="text-left font-normal">Job</th>
                <th className="text-left font-normal">Model</th>
                <th className="text-right font-normal">Calls</th>
                <th className="text-right font-normal">Cost</th>
                <th className="text-right font-normal">Cached</th>
              </tr>
            </thead>
            <tbody>
              {spendRows(d).map(r => (
                <tr key={r.job}>
                  <td>{r.label}</td>
                  <td style={muted}>{r.model} · {r.effort}</td>
                  <td className="text-right data-value">{r.calls}</td>
                  <td className="text-right data-value">{r.cost}</td>
                  <td className="text-right data-value">{r.cache === null ? '—' : `${r.cache}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {handoverLine(d.byJob) && <p className="text-[11px] mt-1" style={muted}>Coach chat: {handoverLine(d.byJob)}</p>}
          {peakModelsLine(d.peakModels) && <p className="text-[11px] mt-1" style={muted}>{peakModelsLine(d.peakModels)}</p>}
          {/* By tier (CIQ-160): what each plan costs in AI, to check against its price. */}
          <table className="w-full mt-2 text-[11px]" aria-label="AI spend by plan">
            <thead>
              <tr style={muted}>
                <th className="text-left font-normal">Plan</th>
                <th className="text-right font-normal">Riders</th>
                <th className="text-right font-normal">Calls</th>
                <th className="text-right font-normal">Cost</th>
                <th className="text-right font-normal">Per rider</th>
              </tr>
            </thead>
            <tbody>
              {tierRows(d.byTier).map(r => (
                <tr key={r.tier}>
                  <td>{r.label}</td>
                  <td className="text-right data-value">{r.riders}</td>
                  <td className="text-right data-value">{r.calls}</td>
                  <td className="text-right data-value">{r.cost}</td>
                  <td className="text-right data-value">{r.perRider}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
