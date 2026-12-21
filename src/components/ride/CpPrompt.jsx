import { Zap } from 'lucide-react'
import { clock } from '../../lib/ride/ride'
import { CP, effortAt, effortAverage } from '../../lib/cpTest'

const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }

// The critical power test in the ride (CIQ-218): which effort is on or coming, that ERG is off for
// it, and its average power so far. protocol = cpProtocol(); byStep = useRide's per-step totals.
export default function CpPrompt({ protocol, where, steps, byStep }) {
  const at = effortAt(protocol, where)
  if (!at) return null
  const { now, next } = at
  const avg = now ? effortAverage(byStep[now.step]) : null
  const done = protocol.efforts.filter(e => e.step < (where.step?.index ?? 0) && byStep[e.step]?.n)
  const startsIn = next ? steps[next.step].start - (where.step.start + where.into) : null
  return (
    <div className="rounded-md px-3 py-2.5 space-y-1" role="status"
      style={now ? { backgroundColor: 'rgb(var(--rgb-blue) / 0.22)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' } : { backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Zap size={16} strokeWidth={1.75} style={{ color: 'var(--color-white)' }} />
        <p className={now ? 'text-[15px] font-semibold' : 'text-[13px] font-medium'} style={{ color: 'var(--color-white)' }}>
          {now
            ? `Effort ${now.n} of 2: ${now.min} minutes all out. ERG is off, you set the power.`
            : next ? `Critical power test: ${next.min} minutes all out in ${clock(startsIn)}. Spin easy.` : 'Critical power test: cool down.'}
        </p>
        {now && avg != null && <p className="data-value text-[13px]" style={{ color: 'var(--color-white)' }}>Average {avg} W</p>}
      </div>
      {now?.n === 2 && <p className="text-[12px]" style={dim}>Even pacing: the hardest you can hold for all {CP.LONG_MIN} minutes.</p>}
      {done.length > 0 && (
        <p className="data-value text-[12px]" style={dim} aria-label="Efforts">
          {done.map(e => `${e.min} min ${effortAverage(byStep[e.step])} W`).join(' · ')}
        </p>
      )}
    </div>
  )
}
