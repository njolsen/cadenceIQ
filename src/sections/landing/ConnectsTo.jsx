import { SOURCES, byBucket, landingStatus } from '../../lib/connections'

// "Connects to what you already use" (CIQ-41), from the one list of sources (CIQ-94), in the
// same buckets as Settings → Connections (CIQ-166): each says what it's the record for.
// .fit upload is left out here: it isn't an app you already use.
const ROLES = {
  bike: 'Outdoor rides, straight from the device that recorded them.',
  indoor: 'Indoor rides, from the platform you ride on.',
  wearable: 'Recovery, HRV, sleep and calories. Optional: no wearable, no penalty.',
  calendar: 'Your busy times, so riding fits your day.',
  extra: 'Ride files from any device, your history from an export, and what only Strava has.',
}

export default function ConnectsTo() {
  const buckets = byBucket(SOURCES.filter(s => s.kind !== 'upload'))
  return (
    <section style={{ backgroundColor: 'var(--color-surface)' }}>
      <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-16 min-[900px]:py-20">
        <h2 className="m-0 text-[2rem] min-[900px]:text-[2.4rem] leading-[1.1] tracking-[-0.02em]">Connects to what you already use</h2>
        <p className="mt-3 max-w-[640px]" style={{ color: 'var(--color-icon)' }}>
          One source for each kind of data, so nothing is counted twice: your bike computer for outdoor rides, your indoor platform for indoor rides, your wearable for health.
        </p>
        <div className="mt-9 flex flex-col gap-10">
          {buckets.map(b => (
            <div key={b.key}>
              <h3 className="display m-0 text-[15px] font-semibold">{b.title}</h3>
              <p className="mt-1 text-[14px]" style={{ color: 'var(--color-text-muted)' }}>{ROLES[b.key]}</p>
              <ul className="mt-4 grid grid-cols-2 min-[900px]:grid-cols-4 gap-x-8 gap-y-6">
                {b.rows.map(s => {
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
          ))}
        </div>
      </div>
    </section>
  )
}
