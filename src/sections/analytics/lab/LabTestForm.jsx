import { useRef, useState } from 'react'
import { Paperclip, X } from 'lucide-react'
import {
  LAB_KINDS, KIND_KEYS, MAX_NOTES, REPORT_ACCEPT, cleanResults, resultsToForm, labReportError,
} from '../../../lib/labTests'
import { weightUnit } from '../../../lib/units'

const muted = { color: 'var(--color-text-muted)' }
const input = 'w-full rounded px-2.5 py-1.5 text-sm bg-white'
const box = { border: 'var(--border)' }

// Add or edit one lab test (CIQ-215): kind, date, name, lab, the numbers typed in from the report,
// the report file and notes. onSave(test, { file, dropReport, previous }) throws on failure.
export default function LabTestForm({ test = null, units, today, files, onSave, onCancel }) {
  const [kind, setKind] = useState(test?.kind ?? 'lactate')
  const [date, setDate] = useState(test?.date ?? today)
  const [name, setName] = useState(test?.name ?? '')
  const [lab, setLab] = useState(test?.lab ?? '')
  const [notes, setNotes] = useState(test?.notes ?? '')
  const [numbers, setNumbers] = useState(() => resultsToForm(test?.kind ?? 'lactate', test?.results, units))
  const [file, setFile] = useState(null)
  const [dropReport, setDropReport] = useState(false)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState(null)
  const [saving, setSaving] = useState(false)
  const fileInput = useRef(null)
  const spec = LAB_KINDS[kind]

  function chooseFile(e) {
    const f = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!f) return
    const err = labReportError(f)
    setProblem(err)
    if (!err) { setFile(f); setDropReport(false) }
  }

  async function submit(e) {
    e.preventDefault()
    const { results, errors: found } = cleanResults(kind, numbers, units)
    if (!date) found.date = 'Pick the date of the test'
    if (kind === 'other' && !name.trim()) found.name = 'Give the test a name'
    setErrors(found)
    if (Object.keys(found).length) return
    setSaving(true)
    setProblem(null)
    try {
      await onSave({ ...test, kind, date, name, lab, notes, results }, { file, dropReport, previous: test })
    } catch (err) {
      setProblem(err.message)
      setSaving(false)
    }
  }

  const report = file ? { name: file.name } : (!dropReport && test?.report) || null
  return (
    <form onSubmit={submit} className="card p-4 space-y-4" aria-label={test ? 'Edit lab test' : 'Add a lab test'}>
      <div>
        <p className="label mb-1.5">Type of test</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type of test">
          {KIND_KEYS.map(k => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setErrors({}) }}
              className={`px-3 py-1 rounded text-sm ${kind === k ? 'text-white' : ''}`}
              style={kind === k ? { background: 'var(--color-navy)' } : box}>
              {LAB_KINDS[k].label}
            </button>
          ))}
        </div>
        <p className="text-xs mt-1.5" style={muted}>{spec.hint}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="label">Date</span>
          <input type="date" value={date} max={today} onChange={e => setDate(e.target.value)} className={input} style={box} />
          {errors.date && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors.date}</span>}
        </label>
        <label className="block">
          <span className="label">Name{kind === 'other' ? '' : ' (optional)'}</span>
          <input value={name} maxLength={120} onChange={e => setName(e.target.value)} className={input} style={box}
            placeholder={kind === 'other' ? 'e.g. Sweat test' : spec.label} />
          {errors.name && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors.name}</span>}
        </label>
        <label className="block">
          <span className="label">Lab (optional)</span>
          <input value={lab} maxLength={120} onChange={e => setLab(e.target.value)} className={input} style={box} />
        </label>
      </div>

      {spec.fields.length > 0 && (
        <div>
          <p className="label mb-1.5">Key numbers from the report <span style={muted}>(fill in what you have)</span></p>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            {spec.fields.map(f => (
              <label key={`${kind}-${f.key}`} className="block">
                <span className="text-xs" style={muted}>{f.label}</span>
                <div className="flex items-center gap-1.5">
                  <input inputMode="decimal" value={numbers[f.key] ?? ''} aria-label={f.label}
                    onChange={e => { setNumbers(n => ({ ...n, [f.key]: e.target.value })); setErrors(({ [f.key]: _, ...rest }) => rest) }}
                    className={`${input} data-value`} style={box} />
                  <span className="text-xs whitespace-nowrap" style={muted}>{f.weight ? weightUnit(units) : f.unit}</span>
                </div>
                {errors[f.key] && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors[f.key]}</span>}
              </label>
            ))}
          </div>
        </div>
      )}

      {files && (
        <div>
          <p className="label mb-1.5">Report</p>
          <div className="flex flex-wrap items-center gap-2">
            {report && (
              <span className="inline-flex items-center gap-1.5 text-sm">
                <Paperclip size={14} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />{report.name}
                <button type="button" aria-label="Remove the report" onClick={() => { setFile(null); setDropReport(true) }}>
                  <X size={14} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
                </button>
              </span>
            )}
            <button type="button" className="btn-ghost text-sm" onClick={() => fileInput.current?.click()}>
              {report ? 'Replace' : 'Attach PDF or Word'}
            </button>
            <input ref={fileInput} type="file" accept={REPORT_ACCEPT} className="hidden" aria-label="Report file" onChange={chooseFile} />
          </div>
          <p className="text-xs mt-1" style={muted}>Kept privately for you to open; the numbers above aren’t read from it.</p>
        </div>
      )}

      <label className="block">
        <span className="label">Notes (optional)</span>
        <textarea value={notes} maxLength={MAX_NOTES} rows={2} onChange={e => setNotes(e.target.value)} className={input} style={box}
          placeholder="Protocol, how you felt, what the lab suggested" />
      </label>

      {problem && <p className="text-sm" role="alert" style={{ color: 'var(--color-bad-text)' }}>{problem}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save test'}</button>
      </div>
    </form>
  )
}
