import { formatDistance } from '../../lib/units'
import PageHero from '../../components/PageHero'

const soft = a => `rgb(var(--rgb-white) / ${a})`

// The parts-health ring: the share of tracked parts that are good, coloured in the score bands.
function HealthRing({ healthy, size = 76 }) {
  const r = size / 2 - 6
  const c = 2 * Math.PI * r
  const color = healthy == null ? soft(0.3) : healthy >= 67 ? 'var(--color-good)' : healthy >= 34 ? 'var(--color-medium)' : 'var(--color-bad)'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img"
      aria-label={healthy == null ? 'No parts tracked yet' : `${healthy}% of parts in good shape`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={soft(0.12)} strokeWidth="6" />
        {healthy != null && (
          <circle className="ciq-ring" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" style={{ '--ring-c': c }}
            strokeDasharray={`${(c * healthy) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        )}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="data-value text-[18px] font-semibold" style={{ color: 'var(--color-white)' }}>{healthy == null ? '–' : `${healthy}%`}</span>
        <span className="text-[9px] uppercase tracking-wider mt-1" style={{ color: soft(0.55) }}>healthy</span>
      </span>
    </div>
  )
}

// My Garage's header (CIQ-268): a navy band with the title, the summary line, the garage's
// numbers and how healthy its parts are. stats: garageStats(); summary: garageSummary() or null
// while loading; units: the profile's.
export default function GarageHero({ stats, summary, units }) {
  return (
    <PageHero testId="garage-hero" summaryTestId="garage-summary" eyebrow="Your garage" title="My Garage"
      summary={summary ?? 'Your bikes, their parts and what needs doing.'}
      motif={(
        <svg aria-hidden="true" viewBox="0 0 60 36" className="absolute -right-6 -bottom-10 w-72 pointer-events-none hidden sm:block"
          fill="none" stroke={soft(0.06)} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="13" cy="24" r="9" />
          <circle cx="47" cy="24" r="9" />
          <path d="M13 24 L27 25 L23 10 L13 24 M23 10 L41 9 L44 14 L27 25 M44 14 L47 24 M23 10 L21 6 M18 6 L25 6 M41 9 L45 6" />
        </svg>
      )}
      tiles={stats && [
        { label: 'Bikes', value: stats.bikes },
        { label: 'Ridden', value: formatDistance(stats.miles, units) },
        { label: 'Parts', value: stats.parts },
        { label: 'To check', value: stats.attention, tone: stats.attention ? 'var(--color-medium)' : 'var(--color-good)' },
      ]}
      aside={stats && <HealthRing healthy={stats.healthy} />} />
  )
}
