import { Plus } from 'lucide-react'

// An empty garage (CIQ-268): a drawn bike on a stand, what the garage does, and two ways in:
// add the first bike, or start from the example garage (which the rider can edit).
export default function GarageEmpty({ onAddBike, onExample, addingExample }) {
  return (
    <div className="card px-5 py-8 sm:py-10 flex flex-col items-center text-center" data-testid="garage-empty">
      <svg viewBox="0 0 120 70" className="w-48 sm:w-56" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 64 H112" stroke="var(--color-line)" strokeWidth="2" />
        <g stroke="var(--color-icon)" strokeWidth="2.4">
          <circle cx="30" cy="44" r="16" />
          <circle cx="90" cy="44" r="16" />
          <path d="M30 44 L56 45 L49 18 L30 44 M49 18 L82 16 L86 25 L56 45 M86 25 L90 44 M49 18 L46 11 M40 11 L53 11 M82 16 L88 10" />
        </g>
        <circle cx="56" cy="45" r="3.2" fill="var(--color-pink)" />
        <circle cx="30" cy="44" r="2" fill="var(--color-blue)" />
        <circle cx="90" cy="44" r="2" fill="var(--color-blue)" />
      </svg>
      <h2 className="text-lg font-semibold mt-4" style={{ color: 'var(--color-text)' }}>Your garage is empty</h2>
      <p className="text-sm mt-1 max-w-md" style={{ color: 'var(--color-text-muted)' }}>
        Add a bike and CadenceIQ tracks its chain, tyres and other parts from your rides, and tells you before something wears out.
      </p>
      <div className="flex flex-wrap justify-center gap-2.5 mt-5">
        <button type="button" onClick={onAddBike} className="btn-primary text-[13px] px-4 py-2 inline-flex items-center gap-1.5">
          <Plus size={14} strokeWidth={2.4} /> Add a bike
        </button>
        <button type="button" onClick={onExample} disabled={addingExample} className="btn-ghost text-[13px] px-4 py-2 disabled:opacity-50">
          {addingExample ? 'Adding…' : 'Use example garage'}
        </button>
      </div>
    </div>
  )
}
