import { useState } from 'react'
import { workoutToZwo, workoutFileName } from './zwo'

// Downloads text as a file in the browser.
function download(text, fileName, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// The builder's "Ride it in…" row (CIQ-24): download the workout as a Zwift file, with how to
// add it to Zwift. Works on what's in the builder, saved or not.
export default function WorkoutExport({ name, blocks }) {
  const [help, setHelp] = useState(false)
  const empty = blocks.length === 0
  const pill = { backgroundColor: 'rgb(var(--rgb-ink) / 0.05)', color: 'var(--color-blue-text)', opacity: empty ? 0.4 : 1 }

  return (
    <div className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
      <div className="flex flex-wrap items-center gap-2">
        <span>Ride it in</span>
        <button type="button" disabled={empty} onClick={() => download(workoutToZwo({ name, blocks }), workoutFileName(name, 'zwo'), 'application/xml')}
          className="px-3 py-1 rounded-full font-semibold" style={pill}>↓ Zwift (.zwo)</button>
        <button type="button" onClick={() => setHelp(h => !h)} className="underline">{help ? 'Hide' : 'How?'}</button>
      </div>
      {help && (
        <p className="mt-1.5 leading-relaxed">
          Save the file in <span className="data-value">Documents/Zwift/Workouts/&lt;your Zwift ID&gt;/</span> on the computer that runs
          Zwift (the ID folder is already there), then restart Zwift: it&apos;s under Custom Workouts. Targets are % of FTP, so Zwift
          uses the FTP set in Zwift.
        </p>
      )}
    </div>
  )
}
