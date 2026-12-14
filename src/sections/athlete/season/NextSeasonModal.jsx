import { useState } from 'react'
import { proposeNextSeason } from './nextSeason'
import { planSettings } from './seasonPlan'

const muted = { color: 'var(--color-text-muted)' }
const fmt = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const field = 'w-full rounded px-3 py-2 text-sm outline-none data-value'

// Set up next season (CIQ-144): the proposed dates (editable), the season plan's settings carried
// over and the races already saved for after this season. This season stays as it is.
// onStart({ start, end, plan }) → true when saved.
export default function NextSeasonModal({ season, races, usual, today, onStart, onClose }) {
  const [proposal] = useState(() => proposeNextSeason(season, races, usual))
  const [start, setStart] = useState(proposal.start)
  const [end, setEnd] = useState(proposal.end)
  const [saving, setSaving] = useState(false)
  const settings = planSettings(proposal.plan)
  const valid = start && end && start < end && start > season.end
  const inNew = proposal.races.filter(r => r.date >= start && r.date <= end)
  const hasA = inNew.some(r => r.priority === 'A Race')

  async function startSeason() {
    if (!valid) return
    setSaving(true)
    const ok = await onStart({ start, end, plan: proposal.plan })
    if (ok) onClose()
    else setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-label="Set up next season"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.55)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-md rounded-lg p-6 space-y-4 text-sm overflow-y-auto" style={{ backgroundColor: 'var(--color-white)', maxHeight: '90vh' }}>
        <div>
          <p className="font-semibold text-base">Set up next season</p>
          <p className="text-xs mt-0.5" style={muted}>
            This season {today > season.end ? 'ended' : 'ends'} {fmt(season.end)}. It stays as it is, with its races, under My races.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-[11px] font-medium" style={muted}>Starts
            <input type="date" value={start} onChange={e => setStart(e.target.value)} className={`${field} mt-1`} style={{ border: 'var(--border)' }} />
          </label>
          <label className="text-[11px] font-medium" style={muted}>Ends
            <input type="date" value={end} onChange={e => setEnd(e.target.value)} className={`${field} mt-1`} style={{ border: 'var(--border)' }} />
          </label>
        </div>
        {!valid && <p className="text-xs" style={{ color: 'var(--color-bad-text)' }}>Start after {fmt(season.end)} and end after the start.</p>}

        <div>
          <p className="section-title mb-1">Season plan</p>
          <p>
            Usual week{' '}
            {settings.weeklyTss
              ? <><span className="data-value font-semibold">{settings.weeklyTss}</span> TSS <span style={muted}>
                  {proposal.usualFrom === 'rides' ? '(your last 6 weeks)' : '(kept from this season)'}</span></>
              : <span style={muted}>not set: add it in the Plan tab for weekly targets</span>}
          </p>
          <p style={muted}>
            Build <span className="data-value">{settings.buildWeeks}</span> · peak <span className="data-value">{settings.peakWeeks}</span> · taper <span className="data-value">{settings.taperWeeks}</span> weeks before each A race
          </p>
        </div>

        <div>
          <p className="section-title mb-1">Races already saved</p>
          {proposal.races.length === 0 && <p style={muted}>None yet. Add them in My races once it&apos;s set up.</p>}
          <ul className="space-y-0.5">
            {proposal.races.map(r => {
              const outside = r.date < start || r.date > end
              return (
                <li key={r.id} className="flex gap-2" style={outside ? muted : undefined}>
                  <span className="data-value w-24 shrink-0">{fmt(r.date)}</span>
                  <span className="flex-1 truncate">{r.name}</span>
                  <span className="shrink-0" style={r.priority === 'A Race' && !outside ? { color: 'var(--color-pink-text)' } : muted}>
                    {outside ? 'after these dates' : r.priority}
                  </span>
                </li>
              )
            })}
          </ul>
          {!hasA && <p className="text-xs mt-1" style={muted}>Mark a race as an A race and the plan&apos;s blocks are laid out back from it.</p>}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost">Not now</button>
          <button type="button" onClick={startSeason} disabled={!valid || saving} className="btn-primary disabled:opacity-60">
            {saving ? 'Saving…' : 'Start next season'}
          </button>
        </div>
      </div>
    </div>
  )
}
