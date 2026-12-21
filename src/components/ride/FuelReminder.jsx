import { Cookie } from 'lucide-react'

const btn = 'rounded-md px-3 py-1.5 text-[13px] font-medium'

// The reminder (CIQ-212): take N g of carbs now, with Ate it / Skip. Shown at the top of the ride.
// Following a lab test (CIQ-217) it says why: the time below LT1 / between / above LT2 so far.
export default function FuelReminder({ fuel }) {
  if (!fuel.reminder) return null
  return (
    <div role="alert" className="rounded-md px-3 py-2.5 flex flex-wrap items-center gap-3"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.22)', border: '1px solid rgb(var(--rgb-blue) / 0.5)' }}>
      <Cookie size={20} strokeWidth={1.75} style={{ color: 'var(--color-white)' }} />
      <div className="flex-1 min-w-[12rem]">
        <p className="text-[15px] font-semibold" style={{ color: 'var(--color-white)' }}>
          Fuel: take <span className="data-value">{fuel.reminder.grams}</span> g of carbs now
        </p>
        {fuel.lab && fuel.why && <p className="text-[12px] mt-0.5" style={{ color: 'rgb(var(--rgb-white) / 0.72)' }}>For your ride so far: {fuel.why}</p>}
      </div>
      <button onClick={fuel.ate} className={btn} style={{ backgroundColor: 'var(--color-blue)', color: 'var(--color-white)' }}>Ate it</button>
      <button onClick={fuel.skip} className={btn} style={{ color: 'var(--color-white)', border: '1px solid rgb(var(--rgb-white) / 0.24)' }}>Skip</button>
    </div>
  )
}
