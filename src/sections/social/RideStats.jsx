// A ride's numbers, side by side. stats: [{ label, value, unit }] (rideStats()).
export default function RideStats({ stats }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {stats.map(s => (
        <div key={s.label}>
          <dt className="label">{s.label}</dt>
          <dd className="data-value text-xl font-semibold">
            {s.value}{s.unit && <span className="text-[12px] font-medium" style={{ color: 'var(--color-text-muted)' }}> {s.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
