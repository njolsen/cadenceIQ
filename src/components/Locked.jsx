import { Link } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { SHOW_PRICING, featureOf, unlockTier } from '../lib/tiers'

// A feature the rider's tier doesn't include (CIQ-158): what it does, which tier has it and a
// link to compare plans (CIQ-161). Never inside the readiness score or anything about safety.
// `note` replaces the blurb (e.g. a limit: 'Free keeps 2 bikes'); `compact` is one line.
export default function Locked({ feature, note, compact = false }) {
  const f = featureOf(feature)
  const needs = unlockTier(feature)
  const more = f?.tier === 'free' // a Free feature past its limit
  if (!f || !needs) return null
  const chip = (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ color: 'var(--color-blue-text)', backgroundColor: 'rgb(var(--rgb-blue) / 0.1)' }}>
      <Lock size={11} strokeWidth={1.75} aria-hidden="true" /> {more ? `More in ${needs.name}` : `Part of ${needs.name}`}
    </span>
  )
  const compare = SHOW_PRICING && <Link to="/account#plans" className="font-semibold" style={{ color: 'var(--color-blue-text)' }}>Compare plans</Link>
  if (compact) {
    return (
      <p className="m-0 text-[12px] flex flex-wrap items-center gap-x-2 gap-y-1" style={{ color: 'var(--color-text-muted)' }} data-locked={feature}>
        {chip}<span>{note ?? f.name}</span>{compare}
      </p>
    )
  }
  return (
    <div className="rounded-lg px-3 py-2.5 flex flex-col gap-1.5 text-[12px]" data-locked={feature}
      style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-blue) / 0.04)', color: 'var(--color-text-muted)' }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-[13px]" style={{ color: 'var(--color-text)' }}>{f.name}</span>{chip}
      </div>
      <p className="m-0">{note ?? f.blurb}</p>
      {compare && <p className="m-0">{compare}</p>}
    </div>
  )
}
