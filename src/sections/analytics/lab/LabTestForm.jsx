import { useRef, useState } from 'react'
import { FileText, Paperclip, X } from 'lucide-react'
import {
  LAB_KINDS, KIND_KEYS, MAX_NOTES, REPORT_ACCEPT, cleanResults, resultsToForm, labReportError,
} from '../../../lib/labTests'
import { weightUnit } from '../../../lib/units'
import { readLabReport } from '../../../lib/labReport'
import { reportText } from './reportText'

const muted = { color: 'var(--color-text-muted)' }
const FromReport = () => <span className="ml-1.5 text-xs font-normal" style={{ color: 'var(--color-blue-text)' }}>from report</span>
const input = 'w-full rounded px-2.5 py-1.5 text-sm bg-white'
const box = { border: 'var(--border)' }

// Add or edit one lab test (CIQ-215): kind, date, name, lab, the numbers from the report, the
// report file and notes. The report comes first (CIQ-220): choosing it reads its text in the
// browser (reportText) and fills in what lib/labReport.js finds (kind, date, lab, numbers),
// never over something already typed; each filled field says it came from the report until
// it's changed. files: false when reports can't be kept (local-only), but they're still read.
// onSave(test, { file, dropReport, previous }) throws on failure.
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
  const [reading, setReading] = useState(null) // { status: 'reading' | 'done' | 'error', name, text }
  const [fromReport, setFromReport] = useState(() => new Set()) // field keys (and kind / date / lab) the report filled
  const fileInput = useRef(null)
  const spec = LAB_KINDS[kind]
  const touched = key => setFromReport(s => { if (!s.has(key)) return s; const n = new Set(s); n.delete(key); return n })

  function chooseFile(e) {
    const f = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!f) return
    const err = labReportError(f)
    setProblem(err)
    if (err) return
    if (files) { setFile(f); setDropReport(false) }
    readReport(f)
  }

  // The report's text → the empty fields. The kind follows the report while no number is typed.
  async function readReport(f) {
    setReading({ status: 'reading', name: f.name })
    let text
    try { text = await reportText(f) } catch (err) {
      setReading({ status: 'error', name: f.name, text: err.message })
      return
    }
    const typed = Object.values(numbers).some(v => String(v ?? '').trim())
    const read = readLabReport(text, { kind: typed || test ? kind : null, today })
    const k = read.kind ?? kind
    const filled = new Set()
    if (k !== kind) { setKind(k); setErrors({}); filled.add('kind') }
    const form = resultsToForm(k, read.results, units)
    const next = typed || k === kind ? { ...numbers } : {}
    for (const [key, v] of Object.entries(form)) {
      if (!String(next[key] ?? '').trim()) { next[key] = v; filled.add(key) }
    }
    setNumbers(next)
    if (read.date && (date === today || !date)) { setDate(read.date); filled.add('date') }
    if (read.lab && !lab.trim()) { setLab(read.lab); filled.add('lab') }
    setFromReport(filled)
    const count = Object.keys(form).filter(key => filled.has(key)).length
    const what = [filled.has('kind') && `the type (${LAB_KINDS[k].label})`, filled.has('date') && 'the date', filled.has('lab') && 'the lab',
      count && `${count} number${count === 1 ? '' : 's'}`].filter(Boolean)
    setReading({
      status: 'done', name: f.name,
      text: what.length
        ? `Filled in ${what.join(', ').replace(/, ([^,]*)$/, ' and $1')} from the report. Check them against it before you save.`
        : 'Nothing we could use was found in this report: type the numbers in.',
    })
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
      <div className="rounded px-3 py-3" style={{ border: 'var(--border)', background: 'rgb(var(--rgb-blue) / 0.05)' }}>
        <div className="flex flex-wrap items-center gap-2">
          <FileText size={18} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
          <p className="text-sm font-semibold mr-auto">{report ? 'Report' : 'Start with the lab’s report'}</p>
          {report && (
            <span className="inline-flex items-center gap-1.5 text-sm">
              <Paperclip size={14} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />{report.name}
              <button type="button" aria-label="Remove the report" onClick={() => { setFile(null); setDropReport(true) }}>
                <X size={14} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} />
              </button>
            </span>
          )}
          <button type="button" className={report ? 'btn-ghost text-sm' : 'btn-primary text-sm'} onClick={() => fileInput.current?.click()} disabled={reading?.status === 'reading'}>
            {report ? 'Replace' : 'Choose PDF or Word'}
          </button>
          <input ref={fileInput} type="file" accept={REPORT_ACCEPT} className="hidden" aria-label="Report file" onChange={chooseFile} />
        </div>
        <p className="text-xs mt-1.5" role="status" style={reading?.status === 'error' ? { color: 'var(--color-medium-text)' } : muted}>
          {reading?.status === 'reading' ? `Reading ${reading.name}…`
            : reading ? reading.text
              : `We read the type of test, its date, the lab and the key numbers from it, here in your browser.${files ? ' The report is kept privately for you to open.' : ''} Or just type them in below.`}
        </p>
      </div>

      <div>
        <p className="label mb-1.5">Type of test{fromReport.has('kind') && <FromReport />}</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type of test">
          {KIND_KEYS.map(k => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setErrors({}); touched('kind') }}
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
          <span className="label">Date{fromReport.has('date') && <FromReport />}</span>
          <input type="date" value={date} max={today} onChange={e => { setDate(e.target.value); touched('date') }} className={input} style={box} />
          {errors.date && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors.date}</span>}
        </label>
        <label className="block">
          <span className="label">Name{kind === 'other' ? '' : ' (optional)'}</span>
          <input value={name} maxLength={120} onChange={e => setName(e.target.value)} className={input} style={box}
            placeholder={kind === 'other' ? 'e.g. Sweat test' : spec.label} />
          {errors.name && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors.name}</span>}
        </label>
        <label className="block">
          <span className="label">Lab (optional){fromReport.has('lab') && <FromReport />}</span>
          <input value={lab} maxLength={120} onChange={e => { setLab(e.target.value); touched('lab') }} className={input} style={box} />
        </label>
      </div>

      {spec.fields.length > 0 && (
        <div>
          <p className="label mb-1.5">Key numbers from the report <span style={muted}>(fill in what you have)</span></p>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
            {spec.fields.map(f => (
              <label key={`${kind}-${f.key}`} className="block">
                <span className="text-xs" style={muted}>{f.label}{fromReport.has(f.key) && <FromReport />}</span>
                <div className="flex items-center gap-1.5">
                  <input inputMode="decimal" value={numbers[f.key] ?? ''} aria-label={f.label}
                    onChange={e => { setNumbers(n => ({ ...n, [f.key]: e.target.value })); setErrors(({ [f.key]: _, ...rest }) => rest); touched(f.key) }}
                    className={`${input} data-value`} style={box} />
                  <span className="text-xs whitespace-nowrap" style={muted}>{f.weight ? weightUnit(units) : f.unit}</span>
                </div>
                {errors[f.key] && <span className="text-xs" style={{ color: 'var(--color-bad-text)' }}>{errors[f.key]}</span>}
              </label>
            ))}
          </div>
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
