import { cleanRate, FUEL, LAB_FUEL, perReminder } from '../../lib/ride/fueling'

const muted = { color: 'var(--color-text-muted)' }

// Fuel before a ride (CIQ-226): reminders on or off, and how many grams of carbs an hour.
// fuel = { on, rate, changed, suggested: fuelPlan() }; lab = the switched-on lab test (CIQ-217).
export default function FuelSetup({ fuel, lab, onChange }) {
  const { on, rate, suggested, changed } = fuel
  const set = next => onChange({ on, rate, ...next })
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">2. Fuel</p>
        <button role="switch" aria-checked={on} aria-label="Fuel reminders" onClick={() => set({ on: !on })} className="flex items-center gap-2 text-[13px] font-medium">
          {on ? 'On' : 'Off'}
          <span className="relative w-10 h-6 rounded-full" style={{ backgroundColor: on ? 'var(--color-blue-text)' : 'var(--color-faint)', transition: 'background-color 150ms' }}>
            <span className="absolute top-1 w-4 h-4 rounded-full" style={{ left: on ? 20 : 4, backgroundColor: 'var(--color-white)', transition: 'left 150ms' }} />
          </span>
        </button>
      </div>
      {on && (
        <div className="flex items-center gap-2 flex-wrap">
          {FUEL.CHOICES.map(r => (
            <button key={r} onClick={() => set({ rate: r })} aria-pressed={rate === r} aria-label={`${r} g an hour`} className="data-value rounded px-3.5 py-1.5 text-[14px] font-semibold"
              style={rate === r ? { backgroundColor: 'var(--color-navy)', color: 'var(--color-white)', border: '1px solid var(--color-navy)' } : { border: 'var(--border)' }}>{r}</button>
          ))}
          <label htmlFor="fuel-rate" className="sr-only">Carbs</label>
          <input id="fuel-rate" type="number" min="5" max={FUEL.MAX_RATE} step="5" value={rate}
            className="data-value w-20 rounded px-2 py-1.5 text-[14px] outline-none" style={{ border: 'var(--border)' }}
            onChange={e => { const r = cleanRate(e.target.value); if (r > 0) set({ rate: r }) }} />
          <span className="text-[13px]" style={muted}>g of carbs an hour</span>
        </div>
      )}
      <p className="text-[12px]" style={muted}>
        {on ? `A reminder every ${FUEL.EVERY_MIN} minutes of riding, about ${perReminder(rate)} g each.` : 'No fuel reminders on this ride.'}{' '}
        {suggested.rate > 0 ? `Suggested: ${suggested.rate} g an hour. ${suggested.reason}.` : `${suggested.reason}.`}
        {changed && <button onClick={() => onChange(null)} className="ml-1.5 underline">Reset</button>}
      </p>
      {lab && (
        <p className="text-[12px] rounded-md px-3 py-2" style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.06)', color: 'var(--color-text)' }}>
          Your lab test{lab.date ? ` (${lab.date})` : ''}: {[lab.lt1 && `LT1 ${lab.lt1.watts} W${lab.lt1.hr ? ` · ${lab.lt1.hr} bpm` : ''}`, lab.lt2 && `LT2 ${lab.lt2.watts} W${lab.lt2.hr ? ` · ${lab.lt2.hr} bpm` : ''}`].filter(Boolean).join(', ')}.
          {suggested.source === 'lab' && ` The suggestion counts ${LAB_FUEL.below} g an hour below LT1, ${LAB_FUEL.between} between and ${LAB_FUEL.above} above LT2 over this workout.`}
          {' '}Both are marked on your zones while you ride.
        </p>
      )}
    </div>
  )
}
