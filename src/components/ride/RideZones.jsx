import { clock } from '../../lib/ride/ride'
import { zoneIndex, zoneRange, zoneSpot } from '../../lib/ride/rideZones'

const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }

// One zone bar (CIQ-211): the rider's zones as equal bands in the zone colours, the one the live
// number is in lit, a marker at the number, the step's target as a caret above, and the time
// spent in each zone under its band.
function ZoneBar({ title, zones, value, target = null, marks = [], unit, seconds, missing }) {
  if (!zones?.length) {
    return (
      <div>
        <p className="text-[13px] font-medium" style={{ color: 'var(--color-white)' }}>{title}</p>
        <p className="text-[12px] mt-1" style={dim}>{missing}</p>
      </div>
    )
  }
  const at = zoneIndex(zones, value)
  const spot = zoneSpot(zones, value)
  const aim = zoneSpot(zones, target)
  const zone = at != null ? zones[at] : null
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-[13px] font-medium" style={{ color: 'var(--color-white)' }}>
          {title}
          {zone
            ? <span className="ml-2 font-semibold" style={{ color: zone.color }}>{zone.name} {zone.label}</span>
            : <span className="ml-2 font-normal" style={dim}>no reading yet</span>}
        </p>
        {zone && <p className="data-value text-[12px]" style={dim}>{zoneRange(zone, unit)}</p>}
      </div>
      {marks.length > 0 && (
        <p className="data-value text-[12px] mt-0.5" style={dim}>{marks.map(m => `${m.label} ${m.value} ${unit}`).join(' · ')} <span className="font-normal">(lab test, dashed)</span></p>
      )}
      <div className="relative mt-3" role="img"
        aria-label={zone ? `${title}: ${zone.name} ${zone.label}` : `${title}: no reading`}>
        {aim != null && (
          <span className="absolute -top-2.5 -ml-1 w-0 h-0" title="Target" aria-hidden="true"
            style={{ left: `${aim * 100}%`, borderLeft: '4px solid transparent', borderRight: '4px solid transparent', borderTop: '6px solid var(--color-white)' }} />
        )}
        <div className="flex gap-0.5 h-3">
          {zones.map((z, i) => (
            <div key={z.id} className="flex-1 rounded-[2px]"
              style={{ backgroundColor: z.color, opacity: i === at ? 1 : 0.3 }} />
          ))}
        </div>
        {marks.map(m => zoneSpot(zones, m.value) != null && (
          <span key={m.label} className="absolute -top-1.5 -bottom-1.5 -ml-px" aria-hidden="true"
            title={`${m.label}: ${m.value} ${unit}`}
            style={{ left: `${zoneSpot(zones, m.value) * 100}%`, borderLeft: '2px dashed rgb(var(--rgb-white) / 0.85)' }} />
        ))}
        {spot != null && (
          <span className="absolute -top-1 -bottom-1 w-1 -ml-0.5 rounded-full" aria-hidden="true"
            style={{ left: `${spot * 100}%`, backgroundColor: 'var(--color-white)', transition: 'left 0.6s ease-out' }} />
        )}
      </div>
      <div className="flex gap-0.5 mt-1.5">
        {zones.map((z, i) => (
          <div key={z.id} className="flex-1 text-center leading-tight" title={`${z.name} ${z.label}: ${zoneRange(z, unit)}`}>
            <p className="text-[11px] font-medium" style={{ color: i === at ? 'var(--color-white)' : dim.color }}>{z.name}</p>
            <p className="data-value text-[12px]" style={dim}>{seconds?.[i] ? clock(seconds[i]) : '–'}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

// The ride view's zones: power (3-second average, with the step's target) and heart rate, with
// time in each zone so far. zones = { power, hr } from the profile; missing ones say where to add them.
// zones.lt (CIQ-217) = the lab test's LT1 / LT2, drawn as dashed lines on both bars.
export default function RideZones({ zones, live, target, inZone }) {
  const lt = zones.lt
  const marksOf = key => [['LT1', lt?.lt1?.[key]], ['LT2', lt?.lt2?.[key]]].filter(([, v]) => v > 0).map(([label, value]) => ({ label, value }))
  return (
    <div className="rounded-2xl p-3 sm:p-4 grid gap-5 sm:grid-cols-2" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }}>
      <ZoneBar title="Power zone" zones={zones.power} value={live.power3s ?? live.power} target={target} marks={marksOf('watts')} unit="W"
        seconds={inZone.power} missing="Add your FTP in Profile to see your power zones." />
      <ZoneBar title="Heart rate zone" zones={zones.hr} value={live.hr} marks={marksOf('hr')} unit="bpm"
        seconds={inZone.hr} missing="Add your threshold or max heart rate in Profile to see your heart rate zones." />
    </div>
  )
}
