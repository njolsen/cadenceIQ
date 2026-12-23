import { useDevices } from '../../context/DevicesContext'
import { matchText } from '../../lib/ride/trainerMode'

// Power match (CIQ-202), shown once a trainer and a power meter are both connected: ERG holds the
// meter's watts, not the trainer's own (the numbers on screen are always the meter's).
export default function PowerMatch() {
  const { match, setPowerMatch } = useDevices()
  return (
    <section aria-label="Power match" className="rounded-lg p-3 space-y-1" style={{ border: 'var(--border)' }}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold">Power match</p>
        <button role="switch" aria-checked={match.on} aria-label="Power match" onClick={() => setPowerMatch(!match.on)} className="flex items-center gap-2 text-[13px] font-medium">
          {match.on ? 'On' : 'Off'}
          <span className="relative w-10 h-6 rounded-full" style={{ backgroundColor: match.on ? 'var(--color-blue-text)' : 'var(--color-faint)', transition: 'background-color 150ms' }}>
            <span className="absolute top-1 w-4 h-4 rounded-full" style={{ left: match.on ? 20 : 4, backgroundColor: 'var(--color-white)', transition: 'left 150ms' }} />
          </span>
        </button>
      </div>
      <p className="text-[12px] leading-snug" style={{ color: 'var(--color-text-muted)' }}>{matchText(match.offset, match.on)} Your power numbers come from the power meter either way.</p>
    </section>
  )
}
