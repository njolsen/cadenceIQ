import { useState } from 'react'
import { workoutToZwo, workoutFileName } from './zwo'
import { workoutToFit } from './fitWorkout'

// Downloads text or bytes as a file in the browser.
function download(content, fileName, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// The builder's "Ride it in…" row: download the workout as a Zwift file (CIQ-24) or a FIT
// workout for a Garmin head unit (CIQ-25), with how to add each. Works on what's in the
// builder, saved or not.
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
        <button type="button" disabled={empty} onClick={() => download(workoutToFit({ name, blocks }), workoutFileName(name, 'fit'), 'application/octet-stream')}
          className="px-3 py-1 rounded-full font-semibold" style={pill}>↓ Garmin (.fit)</button>
        <button type="button" onClick={() => setHelp(h => !h)} className="underline">{help ? 'Hide' : 'How?'}</button>
      </div>
      {help && (
        <div className="mt-1.5 leading-relaxed flex flex-col gap-1">
          <p>
            <span className="font-semibold" style={{ color: 'var(--color-text)' }}>Zwift:</span> save the file in{' '}
            <span className="data-value">Documents/Zwift/Workouts/&lt;your Zwift ID&gt;/</span> on the computer that runs Zwift (the ID
            folder is already there), then restart Zwift: it&apos;s under Custom Workouts.
          </p>
          <p>
            <span className="font-semibold" style={{ color: 'var(--color-text)' }}>Garmin Edge:</span> plug the Edge into your computer
            and copy the file into its <span className="data-value">Garmin/NewFiles</span> folder, then unplug it: it&apos;s under
            Training › Workouts. Sending it straight to the device needs Garmin&apos;s approval, which is still pending.
          </p>
          <p>Targets are % of FTP, so each app uses the FTP set in it (Garmin gets a ±5% band).</p>
        </div>
      )}
    </div>
  )
}
