import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Upload } from 'lucide-react'
import { uploadFitFile } from '../../../services/activitiesApi'
import { saveRides } from '../../../services/ridesApi'
import { useAuth } from '../../../context/AuthContext'
import { formatTss } from '../../../lib/tss'
import { uploadSummary, isFitFile, progressText } from './fitUploadSummary'

const dayText = date => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// "Upload .fit" button for rides from any device or app (Zwift, Rouvy, MyWhoosh exports, CIQ-128):
// any number of files, one after another, with progress, a line of counts and each file's result.
// iconOnly: the app's month bar (CIQ-308), just the icon.
export default function FitUpload({ ftp, onUploaded, iconOnly = false }) {
  const { user } = useAuth()
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const [progress, setProgress] = useState(null) // { done, total } while uploading
  const [result, setResult] = useState(null)     // { summary, files: [{ name, status, text }] }
  const [open, setOpen] = useState(null)        // where the results panel sits: { top, right } (fixed, so the calendar card can't clip it)

  // The panel is placed once, so it closes rather than drift when the page scrolls.
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(null)
    const onKey = e => { if (e.key === 'Escape') close() }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  async function handleFiles(fileList) {
    const files = [...fileList]
    if (!files.length) return
    setResult(null)
    setOpen(null)
    const results = []
    for (const [i, file] of files.entries()) {
      setProgress({ done: i, total: files.length })
      if (!isFitFile(file)) { results.push({ name: file.name, status: 'failed', text: 'Not a .fit file' }); continue }
      try {
        const { activity, duplicate } = await uploadFitFile(file, ftp)
        // Saved straight away: the next ride sync only looks back a few days, and this ride may be older.
        await saveRides(user?.id, [activity])
        results.push({ name: file.name, status: duplicate ? 'duplicate' : 'added',
          text: duplicate ? `${dayText(activity.date)}: already uploaded`
            : `${dayText(activity.date)} · ${activity.duration} · ${formatTss(activity.est_tss, activity.tss_estimated)} TSS` })
      } catch (e) {
        results.push({ name: file.name, status: 'failed', text: e.message })
      }
    }
    setProgress(null)
    if (inputRef.current) inputRef.current.value = ''
    const summary = uploadSummary(results)
    setResult({ summary, files: results })
    if (summary.failed) showResults()
    if (summary.added) onUploaded?.()
  }

  function showResults() {
    const r = boxRef.current?.getBoundingClientRect()
    setOpen(r ? { top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) } : { top: 80, right: 8 })
  }

  const busy = progress != null
  return (
    <div ref={boxRef} className="flex items-center gap-2 min-w-0">
      {result && (
        <button type="button" onClick={() => (open ? setOpen(null) : showResults())} aria-expanded={Boolean(open)}
          className="text-[11px] truncate underline decoration-dotted"
          style={{ color: result.summary.ok ? 'var(--color-text-muted)' : 'var(--color-bad-text)' }}>
          {result.summary.text}
        </button>
      )}
      <input ref={inputRef} type="file" accept=".fit" multiple className="hidden"
        onChange={e => handleFiles(e.target.files)} />
      <button onClick={() => inputRef.current?.click()} disabled={busy}
        title="Add rides from any bike computer or app (Garmin, Wahoo, Zwift, Rouvy, MyWhoosh…): pick as many .fit files as you like"
        aria-label={iconOnly && !busy ? 'Upload .fit files' : undefined}
        className={`shrink-0 rounded text-[11px] font-medium inline-flex items-center gap-1 ${iconOnly && !busy ? 'w-8 h-8 justify-center' : 'px-2.5 py-1'}`}
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)', opacity: busy ? 0.6 : 1 }}>
        {busy ? progressText(progress.done, progress.total) : iconOnly ? <Upload size={16} strokeWidth={1.75} aria-hidden="true" /> : <><Upload size={12} strokeWidth={1.75} aria-hidden="true" /> Upload .fit files</>}
      </button>
      {result && open && createPortal(
        <div role="region" aria-label="Upload results" className="fixed z-50 w-80 max-w-[90vw] rounded p-2 text-[12px]"
          style={{ top: open.top, right: open.right, backgroundColor: 'var(--color-surface)', border: 'var(--border)' }}>
          <div className="flex items-center justify-between mb-1">
            <span className="font-semibold">{result.summary.text}</span>
            <button type="button" onClick={() => setOpen(null)} className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Close</button>
          </div>
          <ul className="m-0 p-0 list-none max-h-64 overflow-y-auto">
            {result.files.map((f, i) => (
              <li key={i} className="py-1" style={{ borderTop: i ? 'var(--border)' : 'none' }}>
                <p className="m-0 truncate" title={f.name}>{f.name}</p>
                <p className="m-0" style={{ color: f.status === 'failed' ? 'var(--color-bad-text)' : 'var(--color-text-muted)' }}>
                  {f.status === 'added' ? 'Added ' : ''}{f.text}
                </p>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  )
}
