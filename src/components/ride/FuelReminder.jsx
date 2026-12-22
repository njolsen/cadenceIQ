import { Utensils } from 'lucide-react'

// Time to eat (CIQ-226): how many grams now. It goes on Got it, or by itself after a while.
export default function FuelReminder({ fuel }) {
  if (!fuel.reminder) return null
  return (
    <div role="alert" className="sticky top-2 z-[5] rounded-md px-4 py-3 flex items-center gap-3"
      style={{ backgroundColor: 'var(--color-blue-text)', color: 'var(--color-white)' }}>
      <Utensils size={24} strokeWidth={1.75} className="shrink-0 motion-safe:animate-bounce" aria-hidden="true" />
      <p className="flex-1 text-[17px] font-semibold">Time to eat: <span className="data-value">{fuel.reminder.grams} g</span> of carbs</p>
      <button onClick={fuel.gotIt} className="rounded-md px-4 py-2 text-[13px] font-semibold" style={{ backgroundColor: 'var(--color-white)', color: 'var(--color-blue-text)' }}>Got it</button>
    </div>
  )
}
