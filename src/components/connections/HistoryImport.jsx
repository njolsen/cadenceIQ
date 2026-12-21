import { useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useProfile } from '../../context/ProfileContext'
import { readArchive, importRides } from '../../services/historyImport'
import { importSummary, importProgress, sinceDate } from '../../lib/exportArchive'
import { todayIso } from '../../lib/dates'

const muted = { color: 'var(--color-text-muted)' }
const RANGES = [{ key: 'two', label: 'Last 2 years' }, { key: 'all', label: 'Everything' }]

// Bring in my ride history (CIQ-148), under the ride-file row in Connections and the first-sign-in
// step: the .zip that Garmin Connect or Strava gives you, or ride files, opened in the browser;
// only the rides are sent, one at a time, and saved like uploads. Safe to run again.
export default function HistoryImport() {
  const { user } = useAuth()
  const { profile } = useProfile()
  const inputRef = useRef(null)
  const stopRef = useRef(null)
  const [range, setRange] = useState('two')
  const [step, setStep] = useState(null)       // null | 'reading' | { done, total }
  const [result, setResult] = useState(null)   // { summary, failed: [{ name, text }], error }
  const [open, setOpen] = useState(false)

  async function start(fileList) {
    const picked = [...(fileList ?? [])]
    if (inputRef.current) inputRef.current.value = ''
    if (!picked.length) return
    setResult(null)
    setStep('reading')
    const ctrl = new AbortController()
    stopRef.current = ctrl
    let results = []
    let error = null
    try {
      const files = [], lists = []
      for (const f of picked) {
        const a = await readArchive(f)
        files.push(...a.files)
        if (a.strava) lists.push(a.strava)
      }
      if (!files.length) throw new Error('No ride files in it. Choose the .zip from Garmin Connect or Strava, or .fit, .gpx or .tcx files.')
      const strava = lists.length ? new Map(lists.flatMap(m => [...m])) : null
      results = await importRides({ files, strava, userId: user?.id, ftp: profile.ftp, timezone: profile.timezone,
        since: sinceDate(range, todayIso()), onProgress: setStep, signal: ctrl.signal })
    } catch (e) {
      error = e.message
      results = e.results ?? []
    }
    setStep(null)
    stopRef.current = null
    setResult({ summary: importSummary(results), failed: results.filter(r => r.status === 'failed'), error, stopped: ctrl.signal.aborted })
  }

  const busy = step != null
  return (
    <div className="mt-3 pt-3" style={{ borderTop: 'var(--border)' }}>
      <p className="text-[12px] font-semibold">Bring in your ride history</p>
      <p className="text-[11px] leading-snug mt-0.5" style={muted}>
        Garmin doesn&apos;t send rides from before you connect. Download your data from Garmin (Account Center → Data Management → Export your data)
        or Strava (Settings → My Account → Download or delete your account → Request your archive), then choose the .zip here; .fit, .gpx and .tcx files work too.
        It&apos;s opened on this device and only the rides are read: no photos, no GPS tracks kept. Run it again any time: rides already in are skipped.
      </p>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <div role="radiogroup" aria-label="Which rides" className="flex rounded overflow-hidden" style={{ border: 'var(--border)' }}>
          {RANGES.map(r => (
            <button key={r.key} type="button" role="radio" aria-checked={range === r.key} disabled={busy} onClick={() => setRange(r.key)}
              className="text-[11px] px-2.5 py-1"
              style={range === r.key ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-surface)' } : { color: 'var(--color-text)' }}>
              {r.label}
            </button>
          ))}
        </div>
        <input ref={inputRef} type="file" accept=".zip,.fit,.gpx,.tcx,.gz" multiple className="hidden" aria-label="Export file"
          onChange={e => start(e.target.files)} />
        {busy ? (
          <>
            <span className="text-[11px] data-value" role="status">{step === 'reading' ? importProgress(0, 0) : importProgress(step.done, step.total, step.waiting)}</span>
            {step !== 'reading' && <button type="button" onClick={() => stopRef.current?.abort()} className="btn-ghost text-[11px] px-2 py-0.5">Stop</button>}
          </>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()} className="btn-primary text-[11px] px-3 py-1">Choose export file</button>
        )}
      </div>
      {busy && step !== 'reading' && step.total > 0 && (
        <div className="h-1 rounded mt-2 overflow-hidden" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }} aria-hidden="true">
          <div className="h-full" style={{ width: `${Math.round((100 * step.done) / step.total)}%`, backgroundColor: 'var(--color-blue)' }} />
        </div>
      )}
      {result && (
        <div className="mt-2 text-[11px] leading-snug" role="status">
          {result.error && <p style={{ color: 'var(--color-bad-text)' }}>{result.error}</p>}
          {(!result.error || result.summary.added > 0) && (
            <p style={{ color: result.summary.ok ? 'var(--color-good-text)' : 'var(--color-text)' }}>
              {result.stopped ? 'Stopped. ' : ''}{result.summary.text}.{result.summary.added > 0 ? ' Your calendar and fitness now include them.' : ''}
            </p>
          )}
          {result.failed.length > 0 && (
            <>
              <button type="button" onClick={() => setOpen(v => !v)} className="underline decoration-dotted mt-0.5" style={muted}>
                {open ? 'Hide' : 'Show'} the files that couldn&apos;t be read
              </button>
              {open && (
                <ul className="m-0 p-0 list-none mt-1 max-h-40 overflow-y-auto">
                  {result.failed.slice(0, 50).map((f, i) => (
                    <li key={i} className="truncate" title={f.name}><span className="data-value">{f.name.split('/').pop()}</span>: {f.text}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
