import { SOURCES, landingStatus } from '../../lib/connections'

// "Connects to what you already use" (CIQ-41), from the one list of sources (CIQ-94), so the
// page says what Settings → Connections offers: available, through Strava, or coming soon.
// .fit upload is left out here: it isn't an app you already use.
export default function ConnectsTo() {
  const sources = SOURCES.filter(s => s.kind !== 'upload')
  return (
    <section style={{ backgroundColor: 'var(--color-surface)' }}>
      <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-16 min-[900px]:py-20">
        <h2 className="m-0 text-[2rem] min-[900px]:text-[2.4rem] leading-[1.1] tracking-[-0.02em]">Connects to what you already use</h2>
        <p className="mt-3 max-w-[640px]" style={{ color: 'var(--color-icon)' }}>
          Rides come straight from the device that recorded them: Garmin Connect outdoors, Zwift indoors (through Strava for now), any other ride as a file. Strava adds your gear and history.
        </p>
        <ul className="mt-9 grid grid-cols-2 min-[900px]:grid-cols-4 gap-x-8 gap-y-8">
          {sources.map(s => {
            const status = landingStatus(s)
            const soon = status === 'Coming soon'
            return (
              <li key={s.key} className="pt-4" style={{ borderTop: `3px solid ${soon ? 'var(--color-line)' : 'var(--color-navy)'}` }}>
                <p className="display m-0 text-[20px] min-[900px]:text-[22px]">{s.name}</p>
                <p className="mt-1.5 text-[15px]" style={{ color: 'var(--color-icon)' }}>{s.short}</p>
                <p className="mt-2 text-[14px] font-medium" style={{ color: soon ? 'var(--color-text-muted)' : 'var(--color-blue-text)' }}>{status}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
