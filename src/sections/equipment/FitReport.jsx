import { useRef, useState } from 'react'
import { reportFileError, reportUrl } from '../../services/fitReportsApi'

const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }

// The fitter's PDF on a fit (CIQ-64): its name (opens it), Replace and Remove, or Attach.
// reports = { available, attach(fit, file), remove(fit) }; attach / remove resolve true once saved.
export default function FitReport({ fit, reports }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(null) // 'upload' | 'remove' | 'open'
  const [error, setError] = useState(null)

  if (!reports.available) {
    return fit.report
      ? null
      : <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>Sign in to attach your fitter&apos;s PDF report.</p>
  }

  async function choose(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = reportFileError(file)
    if (problem) { setError(problem); return }
    setError(null)
    setBusy('upload')
    await reports.attach(fit, file)
    setBusy(null)
  }

  async function remove() {
    if (!window.confirm(`Remove ${fit.report.name} from this fit?`)) return
    setBusy('remove')
    await reports.remove(fit)
    setBusy(null)
  }

  // Opens a tab first so the browser doesn't block it as a pop-up, then points it at the file.
  async function open() {
    const tab = window.open('', '_blank')
    setBusy('open')
    setError(null)
    try {
      const url = await reportUrl(fit)
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch (err) {
      tab?.close()
      setError(err.message)
    }
    setBusy(null)
  }

  return (
    <div>
      <p className="section-title mb-1">Fit report</p>
      <div className="flex flex-wrap items-center gap-2">
        {fit.report ? (
          <>
            <button onClick={open} disabled={busy !== null}
              className="text-sm font-medium truncate max-w-[16rem] text-left" style={{ color: 'var(--color-blue-text)' }}
              title={fit.report.name}>
              {busy === 'open' ? 'Opening…' : `📄 ${fit.report.name}`}
            </button>
            <button onClick={() => input.current.click()} disabled={busy !== null}
              className="text-[11px] px-3 py-1 rounded-full font-medium" style={pill}>
              {busy === 'upload' ? 'Uploading…' : 'Replace'}
            </button>
            <button onClick={remove} disabled={busy !== null}
              className="text-[11px] px-3 py-1 rounded-full font-medium" style={pill}>
              {busy === 'remove' ? 'Removing…' : 'Remove'}
            </button>
          </>
        ) : (
          <button onClick={() => input.current.click()} disabled={busy !== null}
            className="text-[11px] px-3 py-1 rounded-full font-medium" style={pill}>
            {busy === 'upload' ? 'Uploading…' : '+ Attach PDF report'}
          </button>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" className="hidden" onChange={choose} />
      </div>
      {error && <p className="text-xs mt-1" style={{ color: 'var(--color-bad-text)' }}>{error}</p>}
    </div>
  )
}
