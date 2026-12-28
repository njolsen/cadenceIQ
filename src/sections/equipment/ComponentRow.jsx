import { useState } from 'react'
import { todayIso } from '../../lib/dates'
import { distanceUnit, distanceToDisplay, distanceFromDisplay, formatDistance } from '../../lib/units'
import { useProfile } from '../../context/ProfileContext'
import { STATUS, deriveStatus, deriveAgeStatus, computeOwned, componentWear, outdoorOnly } from './garageData'

const inputStyle = { backgroundColor: 'var(--color-white)', border: '0.5px solid rgb(var(--rgb-ink) / 0.12)', color: 'var(--color-text)' }

const fmtDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const pctOf = (miles, limit) => (limit ? Math.min(Math.round((miles / limit) * 100), 100) : 0)

// How the wear number was reached, or what's missing to count ridden distance (in the profile's units, CIQ-132).
function wearExplainer(w, comp, units) {
  const n = mi => distanceToDisplay(mi, units).toLocaleString('en-US')
  if (w.missing) return `Set the ${w.missing === 'odometer' ? "bike's odometer" : w.missing === 'purchase date' ? "bike's purchase date" : 'install date'} to count the distance ridden since it went on.`
  return `${n(w.base)} at install + ${w.estimated ? '~' : ''}${n(w.ridden)} ridden since ${fmtDate(w.installedOn)} = ${formatDistance(w.miles, units)}`
    + (w.estimated ? " · estimated from the bike's odometer: make it your bike for outdoor or indoor rides, or link its Strava bike, above for the real distance" : '')
    + (w.linked ? ' · from the rides on this bike' : '')
    + (w.linked && w.indoor > 0 ? (outdoorOnly(comp) ? ` (${formatDistance(w.indoor, units)} indoors left out)` : ` (incl. ${formatDistance(w.indoor, units)} indoors)`) : '')
}

// One component's wear row: miles at install plus miles ridden on the bike since it was
// installed (see componentWear). Clicking opens an edit panel; changes are saved with
// onUpdate(patch), "Mark as replaced today" starts it again from 0, Retire takes it off the bike.
export default function ComponentRow({ comp, bike, ageBased, open, onToggle, onUpdate, onRetire }) {
  const { profile: { units } } = useProfile()
  const unit = distanceUnit(units)
  const [draft, setDraft] = useState(null)
  const [confirmRetire, setConfirmRetire] = useState(false)
  const purchasedOn = bike.purchasedOn
  const wear = componentWear(comp, bike)
  const status = ageBased ? deriveAgeStatus(purchasedOn) : deriveStatus(wear.miles, comp.limit)
  const s = STATUS[status]
  const [now] = useState(() => Date.now()) // the age as of when the row was opened
  const ageYears = ageBased && purchasedOn ? (now - new Date(purchasedOn)) / (365.25 * 86400000) : null
  const pct = ageBased
    ? (ageYears != null ? Math.min(Math.round(ageYears / 7 * 100), 100) : 0)
    : pctOf(wear.miles, comp.limit)

  const d = draft ?? {
    miles: String(distanceToDisplay(comp.miles, units)), limit: comp.limit == null ? '' : String(distanceToDisplay(comp.limit, units)),
    lastReplaced: comp.lastReplaced ?? '', installedWithBike: comp.installedWithBike,
  }
  // The draft is in the profile's units; wear is worked out in miles.
  const dMiles = distanceFromDisplay(d.miles, units) || 0
  const dLimit = distanceFromDisplay(d.limit, units) || 0
  const dWear = componentWear({ ...d, name: comp.name, miles: dMiles }, bike)
  const dPct = pctOf(dWear.miles, dLimit)
  const dStatus = STATUS[deriveStatus(dWear.miles, dLimit)]

  function toggle() { setDraft(null); setConfirmRetire(false); onToggle() }
  // onUpdate resolves true once saved; on failure the panel stays open with the edits.
  async function save(patch) { if (await onUpdate(patch)) { setDraft(null); onToggle() } }

  return (
    <div>
      <button
        onClick={toggle}
        className="w-full flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 sm:gap-4 px-5 py-3 text-left transition-colors hover:bg-black/[0.015]"
        style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.07)', backgroundColor: open ? 'rgb(var(--rgb-ink) / 0.025)' : 'transparent' }}
      >
        <span className="text-sm font-medium grow basis-[calc(100%-10rem)] min-w-0 sm:grow-0 sm:basis-auto sm:shrink-0 sm:w-[188px]" style={{ color: 'var(--color-text)' }}>{comp.name}</span>
        <div className="order-last sm:order-none basis-[calc(100%-9rem)] grow sm:basis-0 h-1.5 rounded-full" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)' }}>
          <div className="h-1.5 rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: s.bar }} />
        </div>
        <span className="data-value text-xs shrink-0 text-right" style={{ width: 32, color: s.badge.text }}>
          {ageBased ? (ageYears != null ? `${Math.floor(ageYears)}y` : '—') : comp.limit ? `${pct}%` : '—'}
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded font-medium whitespace-nowrap shrink-0"
          style={{ backgroundColor: s.badge.bg, color: s.badge.text, minWidth: 72, textAlign: 'center' }}>
          {s.label}
        </span>
        <span className="order-last sm:order-none data-value text-[10px] shrink-0 text-right whitespace-nowrap" style={{ width: 120, color: 'var(--color-text-muted)' }}>
          {ageBased
            ? (ageYears != null ? computeOwned(purchasedOn) : 'Set purchase date')
            : `${wear.estimated ? '~' : ''}${distanceToDisplay(wear.miles, units).toLocaleString('en-US')} / ${comp.limit != null ? distanceToDisplay(comp.limit, units).toLocaleString('en-US') : '—'} ${unit}`}
        </span>
      </button>

      {open && (
        <div className="px-5 pb-4 pt-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.06)', backgroundColor: 'rgb(var(--rgb-ink) / 0.025)' }}>
          {comp.note && <p className="text-xs leading-relaxed mb-3" style={{ color: 'var(--color-text-muted)' }}>{comp.note}</p>}

          {!ageBased && (
            <>
              <div className="grid grid-cols-3 gap-3 mb-3">
                {[[`${unit === 'km' ? 'Km' : 'Miles'} at install`, 'miles'], [`Limit (${unit})`, 'limit']].map(([label, field]) => (
                  <label key={field} className="block">
                    <span className="section-title mb-1.5 block">{label}</span>
                    <input type="number" min={0}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value" style={inputStyle}
                      value={d[field]} onChange={ev => setDraft({ ...d, [field]: ev.target.value })} />
                  </label>
                ))}
                <div>
                  <label className="block">
                    <span className="section-title mb-1.5 block">Installed</span>
                    <input type="date" max={todayIso()} disabled={d.installedWithBike}
                      className="w-full rounded-xl px-3 py-2 text-sm outline-none data-value disabled:opacity-50" style={inputStyle}
                      value={d.installedWithBike ? purchasedOn : d.lastReplaced}
                      onChange={ev => setDraft({ ...d, lastReplaced: ev.target.value })} />
                  </label>
                  <label className="flex items-center gap-1.5 mt-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--color-text-muted)' }}>
                    <input type="checkbox" checked={d.installedWithBike}
                      onChange={ev => setDraft({ ...d, installedWithBike: ev.target.checked })} />
                    Installed upon purchase
                  </label>
                </div>
              </div>
              <div className="h-1.5 rounded-full mb-1.5" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.08)' }}>
                <div className="h-1.5 rounded-full transition-all" style={{ width: `${dPct}%`, backgroundColor: dStatus.bar }} />
              </div>
              <p className="data-value text-[10px] mb-3" style={{ color: 'var(--color-text-muted)' }}>{wearExplainer(dWear, comp, units)}</p>
            </>
          )}

          <div className="flex gap-2">
            {!ageBased && (
              <>
                <button onClick={() => save({ miles: 0, lastReplaced: todayIso(), installedWithBike: false })}
                  className="flex-1 rounded-xl py-2 text-sm font-medium"
                  style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }}>
                  Mark as replaced today
                </button>
                <button onClick={() => save({ miles: dMiles, limit: d.limit === '' ? null : dLimit, lastReplaced: d.lastReplaced, installedWithBike: d.installedWithBike })}
                  className="flex-1 rounded-xl py-2 text-sm font-medium"
                  style={{ backgroundColor: 'var(--color-navy)', color: 'var(--color-white)' }}>
                  Save changes
                </button>
              </>
            )}
            {confirmRetire ? (
              <div className="flex items-center gap-1.5 px-2">
                <span className="text-[11px]" style={{ color: 'var(--color-text-muted)' }}>Remove from bike?</span>
                <button onClick={onRetire} className="text-[11px] px-2.5 py-1 rounded font-semibold"
                  style={{ backgroundColor: 'var(--color-bad)', color: 'var(--color-white)' }}>Yes, retire</button>
                <button onClick={() => setConfirmRetire(false)} className="text-[11px] px-2.5 py-1 rounded font-semibold"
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
