import { useId } from 'react'
import { ChevronDown } from 'lucide-react'

// One Overview v3 card (CIQ-234): a title, a short answer, one picture and a Details
// dropdown that starts closed. actions: [{ label, onClick }],
// an empty state's next steps (the first a blue button, the others outlined, CIQ-301); details: [string], shown only when there are any;
// extra: more shown under the picture; compact: the iPhone app's tighter card (CIQ-306); tour: the first-sign-in tour's target name (lib/tour.js).
export default function OverviewCard({ title, icon: Icon = null, answer, sub, picture = null, extra = null, details = [], actions = [], testId, tour, className = '', compact = false }) {
  const id = useId()
  const muted = 'var(--color-text-muted)'
  const link = 'var(--color-blue-text)'
  return (
    <section aria-labelledby={id} data-testid={testId} data-tour={tour} className={`card relative overflow-hidden ${compact ? 'px-4 pt-3 pb-1 min-w-0' : 'px-5 pt-5 pb-2'} flex flex-col ${className}`}>
      {/* The website's accent line along the top edge (CIQ-322) */}
      {!compact && <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px]" style={{ background: 'linear-gradient(90deg, var(--color-blue), rgb(var(--rgb-blue) / 0))' }} />}
      <div className="flex items-center gap-2.5">
        {!compact && Icon && (
          <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0" aria-hidden="true"
            style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.1)', color: 'var(--color-blue-text)' }}>
            <Icon size={16} strokeWidth={1.75} />
          </span>
        )}
        <h3 id={id} className="text-[13px] font-semibold" style={{ color: muted }}>{title}</h3>
      </div>
      <p className={`${compact ? 'text-[20px]' : 'text-[26px] sm:text-[32px]'} font-bold leading-tight tracking-tight mt-2`}>{answer}</p>
      {sub && <p className="text-[13px] mt-0.5" style={{ color: muted }}>{sub}</p>}
      {picture && <div className={compact ? 'mt-2' : 'mt-3'}>{picture}</div>}
      {extra}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-3">
          {actions.map((a, i) => (
            <button key={a.label} onClick={a.onClick} className={`${i === 0 ? 'btn-primary' : 'btn-ghost'} text-[13px] px-3.5 py-1.5`}>{a.label}</button>
          ))}
        </div>
      )}
      <div className="flex-1" />
      {details.length > 0 && (
        <details className="mt-3 group" style={{ borderTop: '1px solid var(--color-line)' }}>
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer min-h-[40px] flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: link }}>
            <ChevronDown size={14} strokeWidth={2} className="transition-transform group-open:rotate-180" aria-hidden="true" /> Details
          </summary>
          <ul className="pb-3 space-y-1">
            {details.map(d => <li key={d} className="text-[13px]" style={{ color: 'var(--color-icon)' }}>{d}</li>)}
          </ul>
        </details>
      )}
      {!details.length && <div className="h-2" />}
    </section>
  )
}
