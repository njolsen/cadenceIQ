import { useState } from 'react'
import { Paperclip } from 'lucide-react'
import { LAB_KINDS, canUseInRides, resultRows, rideUseHint, testTitle } from '../../../lib/labTests'
import { labReportUrl } from '../../../services/labTestsApi'

const muted = { color: 'var(--color-text-muted)' }
const fmtDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// One saved lab test (CIQ-215): its numbers, notes, the report, Use in rides, Edit and Delete.
export default function LabTestCard({ test, units, onEdit, onRemove, onUseInRides }) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState(null)
  const rows = resultRows(test, units)
  const forRides = LAB_KINDS[test.kind]?.forRides
  const hint = rideUseHint(test)

  // Opens a tab first so the browser doesn't block it as a pop-up, then points it at the file.
  async function open() {
    const tab = window.open('', '_blank')
    setOpening(true)
    setError(null)
    try {
      const url = await labReportUrl(test)
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch (err) {
      tab?.close()
      setError(err.message)
    }
    setOpening(false)
  }

  function remove() {
    if (window.confirm(`Delete ${testTitle(test)} from ${fmtDate(test.date)}${test.report ? ' and its report' : ''}?`)) onRemove()
  }

  return (
    <article className="card p-4 space-y-3" aria-label={testTitle(test)}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="section-title">{testTitle(test)}</p>
          <p className="text-xs" style={muted}>
            {fmtDate(test.date)}{test.lab ? ` · ${test.lab}` : ''}{test.name ? ` · ${LAB_KINDS[test.kind]?.label}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={onEdit} className="btn-ghost text-sm">Edit</button>
          <button onClick={remove} className="btn-ghost text-sm" style={{ color: 'var(--color-bad-text)' }}>Delete</button>
        </div>
      </div>

      {rows.length > 0 && (
        <dl className="grid gap-x-4 gap-y-2 grid-cols-2 sm:grid-cols-4">
          {rows.map(r => (
            <div key={r.key}>
              <dt className="text-xs" style={muted}>{r.label}</dt>
              <dd className="data-value text-base font-semibold">{r.value}{r.unit ? <span className="text-xs font-normal" style={muted}> {r.unit}</span> : null}</dd>
            </div>
          ))}
        </dl>
      )}

      {test.notes && <p className="text-sm whitespace-pre-line">{test.notes}</p>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1" style={{ borderTop: 'var(--border)' }}>
        {test.report && (
          <button onClick={open} disabled={opening} className="inline-flex items-center gap-1.5 text-sm mt-2" style={{ color: 'var(--color-blue-text)' }}>
            <Paperclip size={14} strokeWidth={1.75} />{opening ? 'Opening…' : test.report.name}
          </button>
        )}
        {forRides && (
          <label className="inline-flex items-center gap-2 text-sm mt-2">
            <input type="checkbox" style={{ accentColor: 'var(--color-blue)' }} checked={test.useInRides} disabled={!canUseInRides(test)}
              onChange={e => onUseInRides(e.target.checked)} />
            Use in rides
            <span className="text-xs" style={muted}>
              {hint ?? (test.useInRides ? 'Its thresholds are the ones your rides use' : 'Only one test at a time')}
            </span>
          </label>
        )}
      </div>
      {error && <p className="text-xs" role="alert" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </article>
  )
}
