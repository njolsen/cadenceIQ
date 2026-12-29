import { Flag } from 'lucide-react'

// The next race beside today's session (CIQ-322): its name and the days to go, the Overview's
// one pink readout. race: overviewHeader().race = { name, days }; website only, on a larger screen
// (a phone keeps the race in the header's line).
export default function NextRaceCard({ race }) {
  const days = race.days
  return (
    <section data-testid="next-race" aria-label="Next race" className="card hidden sm:flex sm:col-span-4 flex-col justify-between gap-3 px-6 py-5 min-w-0">
      <div className="flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0" aria-hidden="true"
          style={{ backgroundColor: 'rgb(var(--rgb-pink) / 0.1)', color: 'var(--color-pink-text)' }}>
          <Flag size={16} strokeWidth={1.75} />
        </span>
        <h3 className="text-[14px] font-semibold" style={{ color: 'var(--color-text-muted)' }}>Next race</h3>
      </div>
      <div className="min-w-0">
        <p className="readout-value" style={{ color: 'var(--color-pink-text)' }}>
          {days === 0 ? 'Today' : <>{days}<span className="readout-unit ml-1.5">{days === 1 ? 'day' : 'days'}</span></>}
        </p>
        <p className="text-[16px] font-semibold truncate mt-0.5" title={race.name}>{race.name}</p>
      </div>
    </section>
  )
}
