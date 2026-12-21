import { useEffect, useState } from 'react'
import { AI_PROMPT, EXAMPLE_ROWS, PLAN_COLUMNS, PLAN_FILE_TYPES, PLAN_ZONES, STRUCTURE_RULES } from '../../../lib/planFormat'

const muted = { color: 'var(--color-text-muted)' }
const line = { borderTop: 'var(--border)' }
const EXAMPLE_COLS = ['type', 'week', 'day', 'title', 'duration', 'structure', 'key']

function Step({ n, title, children }) {
  return (
    <li className="flex gap-3">
      <span className="data-value shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-semibold"
        style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>{n}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold">{title}</p>
        <div className="text-[13px] mt-0.5" style={muted}>{children}</div>
      </div>
    </li>
  )
}

// How to make a plan file CadenceIQ can read (CIQ-86): the steps, a copyable prompt for any AI
// chat, what the file holds, an example and the template. The format is lib/planFormat.js.
// With no plan to convert, onBuildPlan opens Build my plan (CIQ-92).
export default function PlanFileGuide({ onClose, onBuildPlan }) {
  const [copied, setCopied] = useState(null) // null | 'ok' | 'failed'
  const [showPrompt, setShowPrompt] = useState(false)

  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(AI_PROMPT)
      setCopied('ok')
    } catch {
      setCopied('failed')
      setShowPrompt(true)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4"
      style={{ backgroundColor: 'rgb(var(--rgb-navy) / 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div role="dialog" aria-label="Make a plan file" className="w-full sm:max-w-2xl sm:rounded-2xl flex flex-col overflow-hidden sm:max-h-[90vh]"
        style={{ backgroundColor: 'var(--color-surface)', boxShadow: '0 8px 40px rgb(var(--rgb-ink) / 0.16)' }}>
        <div className="shrink-0 flex items-center justify-between px-5 py-4" style={{ borderBottom: 'var(--border)' }}>
          <div>
            <p className="section-title">Training plan</p>
            <h2 className="text-[18px] font-semibold">Make a plan file</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-[22px] leading-none px-2" style={muted}>×</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          <p className="text-[14px]">
            CadenceIQ reads plans written as one simple table: a row per session, with its week and day, time and
            intervals. Any AI chat can turn a coach&apos;s PDF, a book&apos;s table or your own notes into that table
            in a minute, so the app itself needs no paid AI to read it.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl px-4 py-3" style={{ border: '1px solid var(--color-blue)', backgroundColor: 'rgb(var(--rgb-blue) / 0.05)' }}>
              <p className="text-[14px] font-semibold">I have a plan</p>
              <p className="text-[13px] mt-0.5" style={muted}>From a coach, a book or your notes: follow the steps below to turn it into a file.</p>
            </div>
            <button onClick={onBuildPlan} className="rounded-xl px-4 py-3 text-left" style={{ border: 'var(--border)' }}>
              <span className="block text-[14px] font-semibold">I need a plan</span>
              <span className="block text-[13px] mt-0.5" style={muted}>Answer a coach&apos;s questions and get a prompt that writes one around you.</span>
              <span className="block text-[12px] font-semibold mt-1.5" style={{ color: 'var(--color-blue-text)' }}>Build my plan</span>
            </button>
          </div>

          <ol className="space-y-4">
            <Step n={1} title="Copy the prompt">
              <div className="flex flex-wrap items-center gap-3 mt-1.5">
                <button onClick={copyPrompt} className="btn-primary text-[13px]">Copy prompt</button>
                <button onClick={() => setShowPrompt(s => !s)} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
                  {showPrompt ? 'Hide prompt' : 'Show prompt'}
                </button>
                {copied === 'ok' && <span className="text-[12px] font-semibold" style={{ color: 'var(--color-good-text)' }}>Copied</span>}
                {copied === 'failed' && <span className="text-[12px]">Couldn&apos;t copy: select the text below and copy it.</span>}
              </div>
              {showPrompt && (
                <textarea readOnly value={AI_PROMPT} onFocus={e => e.target.select()} rows={10} aria-label="AI prompt"
                  className="mt-2 w-full rounded-lg p-2.5 text-[12px] font-mono" style={{ border: 'var(--border)', color: 'var(--color-text)' }} />
              )}
            </Step>
            <Step n={2} title="Paste it into an AI chat with your plan">
              Attach your plan (PDF, photo, Word file or spreadsheet) or paste its text after the prompt. Don&apos;t know
              your FTP? Add &quot;I don&apos;t know my FTP&quot; after the prompt: it adds an FTP test to the first week, so
              every % of FTP session has a real number behind it. Check the reply against your plan: every session there, on the right days.
            </Step>
            <Step n={3} title="Save the reply as a file">
              Download the plan.csv it makes. If it only shows text, paste that into a plain text file named
              plan.csv, or into a spreadsheet. CadenceIQ accepts {PLAN_FILE_TYPES}, as long as the table has the columns below.
            </Step>
            <Step n={4} title="Upload it">
              Use <span className="font-semibold">Upload my plan</span> on the calendar or the Overview. You check what was read before anything is added.
            </Step>
          </ol>

          <section style={line} className="pt-4">
            <h3 className="section-title mb-2">What the file holds</h3>
            <p className="text-[13px] mb-2" style={muted}>
              A header row with these columns, then one row per session. Rows with type phase, week or plan are
              optional: phases (weeks 1-4 = Base), a week&apos;s TSS target, and the plan&apos;s name.
            </p>
            <table className="w-full text-[12px]">
              <tbody>
                {PLAN_COLUMNS.map(c => (
                  <tr key={c.key} style={line}>
                    <td className="py-1 pr-3 font-mono font-semibold align-top whitespace-nowrap">{c.label}</td>
                    <td className="py-1" style={muted}>{c.help}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h3 className="section-title mb-2">Writing the structure</h3>
            <table className="w-full text-[12px] mb-3">
              <tbody>
                {STRUCTURE_RULES.map(([name, rule]) => (
                  <tr key={name} style={line}>
                    <td className="py-1 pr-3 font-semibold align-top whitespace-nowrap">{name}</td>
                    <td className="py-1" style={muted}>{rule}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]" style={muted}>
              {PLAN_ZONES.map(z => (
                <span key={z.zone}><span className="font-mono font-semibold" style={{ color: 'var(--color-text)' }}>{z.zone}</span> {z.name} {z.range}</span>
              ))}
            </div>
          </section>

          <section style={line} className="pt-4">
            <div className="flex items-baseline justify-between gap-3 mb-2">
              <h3 className="section-title">Example</h3>
              <a href="/cadenceiq-plan-template.csv" download className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>
                Download template (.csv)
              </a>
            </div>
            <div className="overflow-x-auto -mx-5 px-5">
              <table className="text-[11px] font-mono min-w-[560px]">
                <thead>
                  <tr>{EXAMPLE_COLS.map(c => <th key={c} className="text-left pr-3 pb-1 font-semibold">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {EXAMPLE_ROWS.map((r, i) => (
                    <tr key={i} style={line}>
                      {EXAMPLE_COLS.map(c => <td key={c} className="py-1 pr-3 align-top" style={c === 'structure' ? undefined : { whiteSpace: 'nowrap' }}>{r[c] ?? ''}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[12px] mt-2" style={muted}>The template also has the sport, date, tss and notes columns.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
