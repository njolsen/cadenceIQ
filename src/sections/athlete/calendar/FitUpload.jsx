import { useRef, useState } from 'react'
import { uploadFitFile } from '../../../services/activitiesApi'
import { saveRides } from '../../../services/ridesApi'
import { useAuth } from '../../../context/AuthContext'
import { formatTss } from '../../../lib/tss'

// "Upload .fit" button for rides from any device. Reports each file's result in one line.
export default function FitUpload({ ftp, onUploaded }) {
  const { user } = useAuth()
  const inputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null) // { text, ok }

  async function handleFiles(fileList) {
    const files = [...fileList]
    if (!files.length) return
    setBusy(true)
    setMessage(null)
    const results = []
    for (const file of files) {
      try {
        const { activity, duplicate } = await uploadFitFile(file, ftp)
        // Saved straight away: the next ride sync only looks back a few days, and this ride may be older.
        await saveRides(user?.id, [activity])
        const day = new Date(activity.date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        results.push({ ok: true, added: !duplicate,
          text: duplicate ? `${day} ride was already uploaded`
            : `Added ${day} · ${activity.duration} · ${formatTss(activity.est_tss, activity.tss_estimated)} TSS` })
      } catch (e) {
        results.push({ ok: false, text: `${file.name}: ${e.message}` })
      }
    }
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ''
    setMessage({ text: results.map(r => r.text).join(' · '), ok: results.every(r => r.ok) })
    if (results.some(r => r.added)) onUploaded?.()
  }

  return (
    <div className="flex items-center gap-2 min-w-0">
      {message && (
        <span className="text-[11px] truncate" title={message.text}
          style={{ color: message.ok ? 'var(--color-text-muted)' : 'var(--color-bad)' }}>{message.text}</span>
      )}
      <input ref={inputRef} type="file" accept=".fit" multiple className="hidden"
        onChange={e => handleFiles(e.target.files)} />
      <button onClick={() => inputRef.current?.click()} disabled={busy}
        title="Add rides from any bike computer or app (Garmin, Wahoo, Hammerhead, Zwift…)"
        className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)', opacity: busy ? 0.6 : 1 }}>
        {busy ? 'Uploading…' : '↑ Upload .fit'}
      </button>
    </div>
  )
}
