import { TriangleAlert } from 'lucide-react'
import { scoreColor } from '../athlete/overview/readiness'
import { EXAMPLE_CALL, EXAMPLE_WEEK } from './landingData'

const muted = { color: 'var(--color-text-muted)' }
const onNavy = { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }

// The landing page's example of the Overview (CIQ-258): the week as a profile with each morning's
// recovery under it, and the today bar offering a swap. A picture: nothing in it can be clicked.
export default function LandingWeek() {
  return (
    <>
      <ol className="mt-4 grid grid-cols-7 gap-1" aria-label="This week's sessions">
        {EXAMPLE_WEEK.map(d => (
          <li key={d.day} className="min-w-0 flex flex-col items-center text-center">
            <div className="w-full h-[88px] flex items-end" aria-hidden="true">
              <div className="w-full rounded-t-[3px]" style={{ height: `${d.height}%`, opacity: d.ridden || d.today ? 1 : 0.55, backgroundColor: d.zone ? `var(--zone-${d.zone})` : 'var(--color-line)' }} />
            </div>
            <span className="mt-1.5 text-[13px] font-bold" style={d.today ? { color: 'var(--color-pink-text)' } : undefined}>{d.day}</span>
            <span className="w-full text-[11px] leading-tight break-words" style={muted}>{d.session}</span>
            {d.recovery != null && (
              <span className="mt-1.5 w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold data-value"
                style={{ border: `2px solid ${scoreColor(d.recovery).fill}` }} aria-label={`Recovery ${d.recovery}`}>{d.recovery}</span>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-xl px-4 py-3" style={onNavy}>
        <p className="m-0 text-[16px] font-bold">Today · {EXAMPLE_CALL.today}</p>
        <p className="mt-2 flex items-start gap-1.5 text-[14px]" style={{ color: 'var(--color-medium)' }}>
          <TriangleAlert size={15} strokeWidth={1.75} className="shrink-0 mt-1" aria-hidden="true" />
          <span>{EXAMPLE_CALL.line} <span className="font-semibold">{EXAMPLE_CALL.offer}</span></span>
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2 text-[13px] font-semibold">
          <span className="px-3 py-1.5 rounded-md" style={{ backgroundColor: 'var(--color-medium)', color: 'var(--color-navy)' }}>Swap to easier</span>
          <span className="px-3 py-1.5 rounded-md" style={{ border: '1px solid rgb(var(--rgb-white) / 0.35)' }}>Keep the plan</span>
        </div>
      </div>
    </>
  )
}
