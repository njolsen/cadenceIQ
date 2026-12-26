import { Check, Minus } from 'lucide-react'
import { TIERS, FEATURES, PRICES, compareCell, tierHighlights } from '../lib/tiers'
import { NATIVE } from '../lib/native'

const muted = { color: 'var(--color-text-muted)' }

function Coming() {
  return (
    <span className="ml-1.5 inline-block rounded-full px-1.5 py-px text-[11px] font-semibold align-middle"
      style={{ color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}>Coming</span>
  )
}

// No prices in the iPhone app (CIQ-204): the App Store allows no pointers to buying outside it.
function Price({ tier }) {
  if (NATIVE) return null
  const p = PRICES[tier]
  if (!p) return <p className="m-0"><span className="data-value text-[28px] font-semibold">$0</span></p>
  return (
    <p className="m-0">
      <span className="data-value text-[28px] font-semibold">${p.month}</span>
      <span className="text-[14px]" style={muted}> a month</span>
      <span className="block text-[13px]" style={muted}>or <span className="data-value">${p.year}</span> a year</span>
    </p>
  )
}

function Cell({ tier, featureKey }) {
  const c = compareCell(tier, featureKey)
  if (!c.has) return <Minus size={14} strokeWidth={1.75} aria-label="Not included" style={{ color: 'var(--color-faint)' }} className="mx-auto" />
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-x-1">
      {c.text ? <span className="data-value text-[12px]">{c.text}</span>
        : <Check size={15} strokeWidth={1.75} aria-label="Included" style={{ color: 'var(--color-good-text)' }} />}
      {c.coming && <Coming />}
    </span>
  )
}

// Free, Base and Peak side by side (CIQ-161), written from FEATURES and PRICES in lib/tiers.js so
// nothing is typed twice: a card per tier with what it adds over the one below, then every
// feature in a table behind Compare every feature. Features not built yet say Coming.
// current: the rider's tier key, marked Your plan (or null on the landing page).
export default function PlanCompare({ current = null, headingLevel = 3 }) {
  const H = `h${headingLevel}`
  return (
    <div className="flex flex-col gap-5" data-plan-compare>
      <ol className="m-0 p-0 list-none grid grid-cols-1 min-[900px]:grid-cols-3 gap-4">
        {TIERS.map((t, i) => {
          const mine = current === t.key
          const list = tierHighlights(t.key)
          return (
            <li key={t.key} aria-label={t.name} className="rounded-2xl p-5 flex flex-col gap-3"
              style={{ backgroundColor: 'var(--color-surface)', border: mine ? '2px solid var(--color-blue-text)' : 'var(--border)' }}>
              <div className="flex items-baseline justify-between gap-2">
                <H className="m-0 text-[20px]">{t.name}</H>
                {mine && <span className="text-[12px] font-semibold rounded-full px-2 py-0.5" style={{ color: 'var(--color-blue-text)', backgroundColor: 'rgb(var(--rgb-blue) / 0.1)' }}>Your plan</span>}
              </div>
              <p className="m-0 text-[15px]" style={muted}>{t.tagline}</p>
              <Price tier={t.key} />
              <p className="m-0 text-[13px] font-semibold pt-3" style={{ borderTop: 'var(--border)' }}>
                {i === 0 ? 'Everything to train on your own:' : `Everything in ${TIERS[i - 1].name}, plus:`}
              </p>
              <ul className="m-0 p-0 list-none flex flex-col gap-2 text-[14px]">
                {list.map(h => (
                  <li key={h.key} className="flex gap-2">
                    <Check size={15} strokeWidth={1.75} aria-hidden="true" className="mt-1 shrink-0" style={{ color: 'var(--color-good-text)' }} />
                    <span>
                      {h.name}{h.text && <span style={muted}>: <span className="data-value">{h.text}</span></span>}
                      {h.coming && <Coming />}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ol>

      <p className="m-0 text-[14px]" style={muted}>
        Nobody is billed yet: CadenceIQ is free while it&apos;s in beta, and beta testers get a year of Base when the beta ends.
        Anything marked Coming isn&apos;t built yet.
      </p>

      <details className="rounded-2xl" style={{ backgroundColor: 'var(--color-surface)', border: 'var(--border)' }}>
        <summary className="cursor-pointer px-5 py-3 text-[15px] font-semibold">Compare every feature</summary>
        <div className="overflow-x-auto px-2 pb-3">
          <table className="w-full text-[13px] border-collapse">
            <caption className="sr-only">Every feature in Free, Base and Peak</caption>
            <thead>
              <tr>
                <th scope="col" className="text-left font-semibold px-3 py-2">Feature</th>
                {TIERS.map(t => (
                  <th key={t.key} scope="col" className="font-semibold px-2 py-2 w-[22%] min-w-[72px]"
                    style={current === t.key ? { color: 'var(--color-blue-text)' } : undefined}>{t.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURES.map(f => (
                <tr key={f.key} style={{ borderTop: 'var(--border)' }}>
                  <th scope="row" className="text-left font-normal px-3 py-2">{f.name}</th>
                  {TIERS.map(t => <td key={t.key} className="text-center px-2 py-2"><Cell tier={t.key} featureKey={f.key} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
