import SourceIcon from '../../components/connections/SourceIcon'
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
    <section>
      <div className="max-w-[1200px] mx-auto px-5 min-[900px]:px-10 py-16 min-[900px]:py-20">
        <h2 className="m-0 text-[2rem] min-[900px]:text-[2.4rem] leading-[1.1] tracking-[-0.02em]">Connects to what you already use</h2>
        <p className="mt-3 max-w-[640px]" style={{ color: 'var(--color-icon)' }}>
          One source for each kind of data, so nothing is counted twice: your bike computer for outdoor rides, your indoor platform for indoor rides, your wearable for health.
        </p>
        <div className="mt-9 flex flex-col gap-10">
          {buckets.map(b => (
            <div key={b.key}>
              <div className="pb-2.5" style={{ borderBottom: 'var(--border)' }}>
                <h3 className="display m-0 text-[15px] font-semibold">{b.title}</h3>
                <p className="mt-1 mb-0 text-[14px]" style={{ color: 'var(--color-text-muted)' }}>{ROLES[b.key]}</p>
              </div>
              <ul className="m-0 p-0 list-none mt-4 grid grid-cols-2 min-[900px]:grid-cols-4 gap-3">
                {b.rows.map(s => {
                  const status = landingStatus(s)
                  const soon = status === 'Coming soon'
                  return (
                    <li key={s.key} className="rounded-xl p-4 flex flex-col gap-2" style={{ backgroundColor: 'var(--color-surface)', border: 'var(--border)', opacity: soon ? 0.8 : 1 }}>
                      <span className="w-9 h-9 rounded-lg inline-flex items-center justify-center" aria-hidden="true"
                        style={{ backgroundColor: soon ? 'rgb(var(--rgb-ink) / 0.06)' : 'rgb(var(--rgb-blue) / 0.1)', color: soon ? 'var(--color-icon)' : 'var(--color-blue-text)' }}>
                        <SourceIcon name={s.icon} size={18} />
                      </span>
                      <p className="display m-0 text-[17px] min-[900px]:text-[18px] leading-tight">{s.name}</p>
                      <p className="m-0 text-[14px] flex-1" style={{ color: 'var(--color-icon)' }}>{s.short}</p>
                      <span className="self-start text-[12px] font-semibold px-2 py-0.5 rounded-full"
                        style={soon ? { color: 'var(--color-text-muted)', backgroundColor: 'rgb(var(--rgb-ink) / 0.06)' } : { color: 'var(--color-blue-text)', backgroundColor: 'rgb(var(--rgb-blue) / 0.1)' }}>{status}</span>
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
