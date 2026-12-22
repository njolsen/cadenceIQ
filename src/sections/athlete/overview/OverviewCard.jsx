import { useId } from 'react'
import { ChevronDown } from 'lucide-react'

// One Overview v3 card (CIQ-234): a question, a short answer, one picture and a Details
// dropdown that starts closed. dark = the navy card (fitness). actions: [{ label, onClick }],
// an empty state's next steps; details: [string], shown only when there are any;
// tour: the first-sign-in tour's target name (lib/tour.js).
export default function OverviewCard({ question, answer, sub, picture = null, details = [], actions = [], dark = false, testId, tour, className = '' }) {
  const id = useId()
  const muted = dark ? 'rgb(var(--rgb-white) / 0.7)' : 'var(--color-text-muted)'
  const link = dark ? 'var(--color-blue)' : 'var(--color-blue-text)'
  return (
    <section aria-labelledby={id} data-testid={testId} data-tour={tour} className={`card px-5 pt-4 pb-2 flex flex-col ${className}`}
      style={dark ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', borderColor: 'var(--color-navy)' } : undefined}>
      <h3 id={id} className="text-[13px] font-semibold" style={{ color: muted }}>{question}</h3>
      <p className="text-[26px] font-bold leading-tight tracking-tight mt-1">{answer}</p>
      {sub && <p className="text-[13px] mt-0.5" style={{ color: muted }}>{sub}</p>}
      {picture && <div className="mt-3">{picture}</div>}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
          {actions.map(a => <button key={a.label} onClick={a.onClick} className="text-[13px] font-semibold" style={{ color: link }}>{a.label}</button>)}
        </div>
      )}
      <div className="flex-1" />
      {details.length > 0 && (
        <details className="mt-3 group" style={{ borderTop: `1px solid ${dark ? 'rgb(var(--rgb-white) / 0.12)' : 'var(--color-line)'}` }}>
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-[40px] flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: link }}>
            <ChevronDown size={14} strokeWidth={2} className="transition-transform group-open:rotate-180" aria-hidden="true" /> Details
          </summary>
          <ul className="pb-3 space-y-1">
            {details.map(d => <li key={d} className="text-[13px]" style={{ color: dark ? 'rgb(var(--rgb-white) / 0.85)' : 'var(--color-icon)' }}>{d}</li>)}
          </ul>
        </details>
      )}
      {!details.length && <div className="h-2" />}
    </section>
  )
}
