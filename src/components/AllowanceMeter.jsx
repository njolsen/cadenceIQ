import { Link } from 'react-router-dom'
import { allowanceLine, moreIn } from '../lib/aiAllowance'
import { SHOW_PRICING } from '../lib/tiers'

// One AI allowance (CIQ-160): '97 of 100 questions left this month' over a thin meter, like a
// storage quota, and once it runs low or out, where to get more (More in Peak · Compare plans).
// allowance: from loadCoachStatus(); tier: the rider's tier (for the next plan up).
export default function AllowanceMeter({ allowance, tier, label }) {
  const line = allowanceLine(allowance)
  if (!line) return null
  const more = tier && (line.out || (line.share ?? 0) >= 0.8) ? moreIn(tier, allowance.feature) : null
  const fill = line.out ? 'var(--color-bad)' : (line.share ?? 0) >= 0.8 ? 'var(--color-medium)' : 'var(--color-blue)'
  return (
    <div className="flex flex-col gap-1" data-allowance={allowance.feature}>
      <p className="text-[12px]" style={{ color: line.out ? 'var(--color-bad-text)' : 'var(--color-text-muted)' }}>
        {label && <span className="font-semibold" style={{ color: 'var(--color-text)' }}>{label} · </span>}
        {line.text}
      </p>
      {line.share !== null && (
        <div className="h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }}
          role="meter" aria-label={label ?? line.text} aria-valuemin={0} aria-valuemax={allowance.limit} aria-valuenow={allowance.used}>
          <div className="h-full rounded-full" style={{ width: `${Math.round(line.share * 100)}%`, backgroundColor: fill }} />
        </div>
      )}
      {SHOW_PRICING && more && (
        <p className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>
          More in {more.name} · <Link to="/account#plans" className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Compare plans</Link>
        </p>
      )}
    </div>
  )
}
