import { useState } from 'react'
import { PART_TYPES, PRICE_RANGE, buildCost, slotChoices, slotParts, money, moneyRange } from './partsData'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'var(--color-white)', color: 'var(--color-text)' }
const FIT = {
  under: { label: 'Within budget', color: 'var(--color-good-text)', fill: 'var(--color-good)' },
  maybe: { label: 'Could go over budget', color: 'var(--color-medium-text)', fill: 'var(--color-medium)' },
  over:  { label: 'Over budget', color: 'var(--color-bad-text)', fill: 'var(--color-bad)' },
}
const rangeText = slot => (PRICE_RANGE[slot] ? `est. ${moneyRange(...PRICE_RANGE[slot])}` : 'no estimate')

// One bike build (CIQ-54): its slots, the part planned for each (or a typical price range
// while empty), and what it adds up to against the budget. onPlace(slot, partId | null),
// onUpdate(patch) and onRemove() resolve true / false.
export default function BuildCard({ build, parts, onUpdate, onRemove, onPlace }) {
  const [open, setOpen] = useState(true)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [name, setName] = useState(build.name)
  const [budget, setBudget] = useState(build.budget == null ? '' : String(build.budget))
  const filled = slotParts(build, parts)
  const cost = buildCost(build, parts)
  const unusedTypes = PART_TYPES.filter(t => !build.slots.includes(t))

  const saveName = () => (name.trim() && name.trim() !== build.name ? onUpdate({ name }) : setName(build.name))
  const saveBudget = () => {
    const v = budget === '' ? null : Number(budget)
    if (v !== build.budget && (v == null || v >= 0)) onUpdate({ budget: v })
  }

  return (
    <div className="card overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full px-5 py-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-left"
        style={{ backgroundColor: open ? 'var(--color-navy)' : 'var(--color-white)' }}>
        <span className="font-semibold text-sm" style={{ color: open ? 'var(--color-white)' : 'var(--color-text)' }}>{build.name}</span>
        <span className="text-[11px]" style={{ color: open ? 'rgb(var(--rgb-white) / 0.5)' : 'var(--color-text-muted)' }}>{build.bikeType} · {cost.filled} of {build.slots.length} parts</span>
        <span className="ml-auto data-value text-xs" style={{ color: open ? 'var(--color-white)' : 'var(--color-text)' }}>{moneyRange(cost.low, cost.high)}</span>
        {cost.fit && <span className="text-[11px] font-medium" style={{ color: open ? FIT[cost.fit].fill : FIT[cost.fit].color }}>{FIT[cost.fit].label}</span>}
      </button>

      {open && <>
        <div className="px-5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end" style={{ borderBottom: '0.5px solid rgb(var(--rgb-ink) / 0.07)' }}>
          <label className="col-span-2">
            <span className="section-title block mb-1">Build name</span>
            <input value={name} onChange={e => setName(e.target.value)} onBlur={saveName} className="w-full text-xs rounded-lg px-2 py-1.5 outline-none" style={fieldStyle} />
          </label>
          <label>
            <span className="section-title block mb-1">Budget ($)</span>
            <input type="number" min="0" value={budget} onChange={e => setBudget(e.target.value)} onBlur={saveBudget}
              className="w-full text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle} />
          </label>
          <div className="text-[11px] leading-relaxed" style={{ color: 'var(--color-text-muted)' }}>
            <div>Owned <span className="data-value" style={{ color: 'var(--color-text)' }}>{money(cost.spent)}</span></div>
            <div>To buy <span className="data-value" style={{ color: 'var(--color-text)' }}>{money(cost.toBuy)}</span></div>
            {cost.estHigh > 0 && <div>Open slots <span className="data-value" style={{ color: 'var(--color-text)' }}>~{moneyRange(cost.estLow, cost.estHigh)}</span></div>}
          </div>
        </div>

        <ul>
          {build.slots.map(slot => {
            const part = filled[slot]
            const choices = slotChoices(build, slot, parts)
            return (
              <li key={slot} className="px-5 py-2 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1 text-xs" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.05)' }}>
                <span className="w-full sm:w-32 shrink-0 font-medium" style={{ color: 'var(--color-text)' }}>{slot}</span>
                <select aria-label={`${slot} part`} value={part?.id ?? ''} onChange={e => onPlace(slot, e.target.value || null)}
                  className="flex-1 min-w-0 text-xs rounded-lg px-2 py-1 outline-none" style={fieldStyle}>
                  <option value="">{choices.length ? `Open · ${rangeText(slot)}` : `No ${slot.toLowerCase()} in your parts · ${rangeText(slot)}`}</option>
                  {choices.map(p => <option key={p.id} value={p.id}>{p.name}{p.status === 'wishlist' ? ' (wishlist)' : ''}</option>)}
                </select>
                <span className="data-value w-16 text-right shrink-0" style={{ color: part ? 'var(--color-text)' : 'var(--color-faint)' }}>
                  {part ? money(part.price) : '—'}
                </span>
                <button onClick={() => onUpdate({ slots: build.slots.filter(s => s !== slot) })} aria-label={`Remove the ${slot} slot`}
                  className="text-sm shrink-0 opacity-40 hover:opacity-100" style={{ color: 'var(--color-text-muted)' }}>×</button>
              </li>
            )
          })}
        </ul>

        <div className="px-5 py-2.5 flex flex-wrap items-center gap-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.07)' }}>
          <select aria-label="Add a slot" value="" onChange={e => e.target.value && onUpdate({ slots: [...build.slots, e.target.value] })}
            className="text-[11px] font-semibold rounded-lg px-2 py-1 outline-none" style={{ ...fieldStyle, color: 'var(--color-blue-text)' }}>
            <option value="">+ Add slot</option>
            {unusedTypes.map(t => <option key={t}>{t}</option>)}
          </select>
          {cost.unknown.length > 0 && (
            <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>No price for {cost.unknown.join(', ')}: not in the total.</span>
          )}
          <span className="ml-auto">
            {confirmRemove ? (
              <span className="flex items-center gap-1.5 text-[11px]">
                <span style={{ color: 'var(--color-text-muted)' }}>Remove this build? Its parts stay in your list.</span>
                <button onClick={onRemove} className="px-2 py-0.5 rounded-full font-semibold" style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Remove</button>
                <button onClick={() => setConfirmRemove(false)} className="px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>Keep</button>
              </span>
            ) : (
              <button onClick={() => setConfirmRemove(true)} className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Remove build</button>
            )}
          </span>
        </div>
      </>}
    </div>
  )
}
