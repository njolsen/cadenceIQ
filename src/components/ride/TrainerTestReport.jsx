import { useState } from 'react'
import { CircleAlert, CircleCheck, Send } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { reportNote, sectionLine, trainerReport } from '../../lib/ride/trainerTest'
import { feedbackAvailable, openFeedback } from '../../services/feedbackApi'

const muted = { color: 'var(--color-text-muted)' }

// After the trainer test (CIQ-203): how ERG did on each part (sprints, long steady, ramp), the
// trainer and its dropouts, and Send the report, which opens Feedback with the report written
// out for the tester to check. record = useRide's record (samples + trainer).
export default function TrainerTestReport({ workout, record }) {
  const { user } = useAuth() ?? {}
  const [feel, setFeel] = useState('')
  const report = trainerReport({ workout, samples: record?.samples, trainer: record?.trainer ?? null })
  if (!report) return null
  const t = report.trainer
  const canSend = feedbackAvailable(user?.id)
  return (
    <div className="max-w-xl mx-auto w-full px-4 sm:px-6 pt-4 sm:pt-6">
      <section aria-label="Trainer test report" className="card p-5 space-y-3">
        <div>
          <p className="section-title">Trainer test</p>
          <p className="text-[13px]" style={muted}>
            {t ? `${t.name}${t.dropouts ? ` · dropped ${t.dropouts} time${t.dropouts === 1 ? '' : 's'} (${t.dropSeconds} s)` : ' · no dropouts'}` : 'No trainer was connected.'}
          </p>
        </div>
        <ul className="space-y-1.5">
          {report.sections.map(s => (
            <li key={s.key} className="flex items-start gap-2 text-[13px]">
              {s.verdict === 'good' && <CircleCheck size={16} strokeWidth={1.75} aria-label="Good" style={{ color: 'var(--color-good-text)' }} className="shrink-0 mt-0.5" />}
              {s.verdict === 'check' && <CircleAlert size={16} strokeWidth={1.75} aria-label="Worth a look" style={{ color: 'var(--color-medium-text)' }} className="shrink-0 mt-0.5" />}
              {!s.verdict && <span className="w-4 shrink-0" />}
              <span className="data-value">{sectionLine(s)}</span>
            </li>
          ))}
        </ul>
        <p className="text-[12px]" style={muted}>
          {report.ok ? 'ERG kept up on every part.' : 'Something here is worth a look: your report helps fix it for this trainer.'} In range = within 5% or 10 W of the target.
        </p>
        {canSend && (
          <div className="space-y-2 pt-1" style={{ borderTop: 'var(--border)' }}>
            <label className="block text-[13px] font-semibold pt-3" htmlFor="trainer-feel">How did ERG feel?</label>
            <textarea id="trainer-feel" value={feel} onChange={e => setFeel(e.target.value)} rows={2} maxLength={500}
              placeholder="e.g. sprints felt late, the ramp was smooth"
              className="w-full text-[13px] px-3 py-2 rounded-xl outline-none resize-none" style={{ border: 'var(--border)' }} />
            <button onClick={() => openFeedback(reportNote(report, { feel }))} className="btn-primary flex items-center gap-2">
              <Send size={15} strokeWidth={1.75} /> Send the report
            </button>
            <p className="text-[12px]" style={muted}>Opens Feedback with the report written out, so you can check it first. It holds the trainer&apos;s name and these numbers only.</p>
          </div>
        )}
      </section>
    </div>
  )
}
