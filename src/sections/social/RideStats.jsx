// A ride's numbers, side by side. stats: [{ label, value, unit }] (rideStats()).
export default function RideStats({ stats }) {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {stats.map(s => (
        <div key={s.label}>
          <dt className="label">{s.label}</dt>
          <dd className="readout-value">
            {s.value}{s.unit && <span className="readout-unit"> {s.unit}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
