import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { STATUS, deriveStatus, deriveAgeStatus, computeOwned } from './garageData'

const inputStyle = { backgroundColor: 'var(--color-white)', border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', color: 'var(--color-text)' }

// One component's wear row. Clicking opens an edit panel; changes are saved with
// onUpdate(patch), "Mark as replaced today" resets its miles, and Retire takes it off the bike.
export default function ComponentRow({ comp, ageBased, purchasedOn, open, onToggle, onUpdate, onRetire }) {
  const [draft, setDraft] = useState(null)
  const [confirmRetire, setConfirmRetire] = useState(false)
  const status = ageBased ? deriveAgeStatus(purchasedOn) : deriveStatus(comp.miles, comp.limit)
  const s = STATUS[status]
  const ageYears = ageBased && purchasedOn ? (Date.now() - new Date(purchasedOn)) / (365.25 * 86400000) : null
  const pct = ageBased
    ? (ageYears != null ? Math.min(Math.round(ageYears / 7 * 100), 100) : 0)
    : comp.limit ? Math.min(Math.round((comp.miles / comp.limit) * 100), 100) : 0

  const d = draft ?? { miles: String(comp.miles), limit: comp.limit == null ? '' : String(comp.limit), lastReplaced: comp.lastReplaced ?? '' }
  const dMiles = Number(d.miles) || 0, dLimit = Number(d.limit) || 0
  const dPct = dLimit ? Math.min(Math.round((dMiles / dLimit) * 100), 100) : 0
  const dStatus = STATUS[deriveStatus(dMiles, dLimit)]

  function toggle() { setDraft(null); setConfirmRetire(false); onToggle() }
  // onUpdate resolves true once saved; on failure the panel stays open with the edits.
  async function save(patch) { if (await onUpdate(patch)) { setDraft(null); onToggle() } }

  return (
    <div>
      <button
        onClick={toggle}
        className="w-full flex items-center gap-4 px-5 py-3 text-left transition-colors hover:bg-black/[0.015]"
        style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.07)', backgroundColor: open ? 'rgb(var(--rgb-ink) / 0.025)' : 'transparent' }}
      >
        <span className="text-sm font-medium shrink-0" style={{ width: 188, color: 'var(--color-text)' }}>{comp.name}</span>
        <div className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}>
          <div className="h-1.5 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: s.bar }} />
        </div>
        <span className="data-value text-xs shrink-0 text-right" style={{ width: 32, color: s.badge.text }}>
          {ageBased ? (ageYears != null ? `${Math.floor(ageYears)}y` : '—') : comp.limit ? `${pct}%` : '—'}
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap shrink-0"
          style={{ backgroundColor: s.badge.bg, color: s.badge.text, minWidth: 72, textAlign: 'center' }}>
          {s.label}
        </span>
        <span className="data-value text-[10px] shrink-0 text-right" style={{ width: 100, color: 'var(--color-text-muted)' }}>
          {ageBased
            ? (ageYears != null ? computeOwned(purchasedOn) : 'Set purchase date')
            : `${comp.miles.toLocaleString()} / ${comp.limit != null ? comp.limit.toLocaleString() : '—'} mi`}
        </span>
      </button>

      {open && (
        <div className="px-5 pb-4 pt-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)', backgroundColor: 'rgb(var(--rgb-ink) / 0.025)' }}>
          {comp.note && <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--color-text-muted)' }}>{comp.note}</p>}

          {!ageBased && (
            <>
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[['Miles used', 'miles', 'number'], ['Mile limit', 'limit', 'number'], ['Last replaced', 'lastReplaced', 'date']].map(([label, field, type]) => (
                  <label key={field} className="block">
                    <span className="section-title mb-1.5 block">{label}</span>
                    <input type={type} min={type === 'number' ? 0 : undefined} max={type === 'date' ? todayIso() : undefined}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value" style={inputStyle}
                      value={d[field]} onChange={ev => setDraft({ ...d, [field]: ev.target.value })} />
                  </label>
                ))}
              </div>
              <div className="h-1.5 rounded-full mb-3" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }}>
                <div className="h-1.5 rounded-full transition-all" style={{ width: `${dPct}%`, backgroundColor: dStatus.bar }} />
              </div>
            </>
          )}

          <div className="flex gap-2">
            {!ageBased && (
              <>
                <button onClick={() => save({ miles: 0, lastReplaced: todayIso() })}
                  className="flex-1 rounded-xl py-2 text-sm font-medium"
                  style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }}>
                  Mark as replaced today
                </button>
                <button onClick={() => save({ miles: dMiles, limit: d.limit === '' ? null : dLimit, lastReplaced: d.lastReplaced })}
                  className="flex-1 rounded-xl py-2 text-sm font-medium"
                  style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
                  Save changes
                </button>
              </>
            )}
            {confirmRetire ? (
              <div className="flex items-center gap-1.5 px-2">
                <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Remove from bike?</span>
                <button onClick={onRetire} className="text-[11px] px-2.5 py-1 rounded-full font-semibold"
                  style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Yes, retire</button>
                <button onClick={() => setConfirmRetire(false)} className="text-[11px] px-2.5 py-1 rounded-full font-semibold"
                  style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.10)', color: 'var(--color-text)' }}>Keep</button>
              </div>
            ) : (
              <button onClick={() => setConfirmRetire(true)} aria-label={`Retire ${comp.name}`} className="rounded-xl px-3 py-2 text-sm"
                style={{ color: 'var(--color-text-muted)', border: 'var(--border)' }}>Retire</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
