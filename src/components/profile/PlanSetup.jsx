import { useState } from 'react'
import { ClipboardList, PencilLine, Upload } from 'lucide-react'
import Logo from '../Logo'

const muted = { color: 'var(--color-text-muted)' }
const CHOICES = [
  { key: 'build', Icon: ClipboardList, title: 'Build my plan', text: 'Answer the questions a coach would ask; get a prompt for any AI chat, or have one built for you, and add it to your calendar.' },
  { key: 'upload', Icon: Upload, title: 'Upload my plan', text: 'Have a plan from a coach, an app or a chat? Upload the file (CSV, Excel, Word or PDF), check what was read and add it.' },
  { key: null, Icon: PencilLine, title: 'I\'ll plan as I go', text: 'Add sessions on the calendar yourself. You can build or upload a plan any time from the top of the calendar.' },
]

// First sign-in, after Connect your apps (CIQ-102): how the rider wants to start their training
// plan. Build and Upload open that flow as the app opens; the third choice just goes in.
// onChoose(start): start is 'build' | 'upload' | null; the app opens even if saving fails.
export default function PlanSetup({ onChoose }) {
  const [busy, setBusy] = useState(false)

  async function choose(start) {
    setBusy(true)
    await onChoose(start)
  }

  return (
    <div className="min-h-screen flex items-start sm:items-center justify-center px-4 py-8" style={{ backgroundColor: 'var(--color-navy)' }}>
      <div className="w-full max-w-lg rounded-xl p-6 sm:p-7 flex flex-col gap-5" style={{ backgroundColor: 'var(--color-surface)' }}>
        <Logo height={30} />
        <div>
          <p className="label">Step 2 of 3 · then a short tour</p>
          <h1 className="font-semibold text-lg">Your training plan</h1>
          <p className="text-sm mt-1" style={muted}>
            The Overview and calendar work from your plan: today's session, its easier and harder versions, and where the week is heading.
          </p>
        </div>
        <ul className="flex flex-col" style={{ borderTop: 'var(--border)' }}>
          {CHOICES.map(({ key, Icon, title, text }) => (
            <li key={title} style={{ borderBottom: 'var(--border)' }}>
              <button onClick={() => choose(key)} disabled={busy}
                className="w-full flex items-start gap-3 py-4 text-left disabled:opacity-60 group">
                <Icon size={20} strokeWidth={1.75} className="shrink-0 mt-0.5" style={{ color: key ? 'var(--color-blue-text)' : 'var(--color-icon)' }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[15px] font-semibold group-hover:underline" style={key ? { color: 'var(--color-blue-text)' } : undefined}>{title}</span>
                  <span className="block text-[13px] mt-0.5 leading-snug" style={muted}>{text}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
