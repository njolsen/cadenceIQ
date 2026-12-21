import { useProfile } from '../../context/ProfileContext'
import { formatDistance } from '../../lib/units'

const fieldStyle = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// Which rides count on this bike (CIQ-118, lib/rideBikes.js): the default bike for outdoor and /
// or indoor rides (rides from Garmin, Zwift or a file carry no bike), and the Strava bike whose
// rides count on it (CIQ-22). gear = [{ id, rides, miles, indoorMiles, lastDate, linkedTo }] from
// saved rides (linkedTo: another bike's name); onLink(gearId | null) and onDefault(kind, on)
// resolve true once saved. Strava only sends the bike's id, so each option shows its rides,
// distance and last ride to recognise it by. A ride's own bike can be changed from its detail.
export default function BikeRides({ bike, gear, onLink, onDefault }) {
  const { profile: { units } } = useProfile()
  const linked = gear.find(g => g.id === bike.stravaGearId)
  const counted = bike.stravaGearId || bike.defaultOutdoor || bike.defaultIndoor
  return (
    <div className="px-5 py-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'var(--color-white)' }}>
      <span className="section-title mb-1.5 block">Rides on this bike</span>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs" style={{ color: 'var(--color-text)' }}>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={bike.defaultOutdoor} disabled={Boolean(bike.retiredOn)}
            onChange={e => onDefault('outdoor', e.target.checked)} />
          My bike for outdoor rides
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={bike.defaultIndoor} disabled={Boolean(bike.retiredOn)}
            onChange={e => onDefault('indoor', e.target.checked)} />
          My bike for indoor rides
        </label>
      </div>
      <p className="text-[11px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
        Rides from Garmin, Zwift or a file don&apos;t say which bike, so they count on your bike for that kind of ride. Change one ride&apos;s bike from its detail on the calendar.
      </p>

      {(gear.length > 0 || bike.stravaGearId) && (
        <label className="block mt-2.5">
          <span className="label mb-1 block">Strava bike</span>
          <select className="w-full sm:w-auto max-w-full text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle}
            value={bike.stravaGearId ?? ''}
            onChange={e => onLink(e.target.value || null)}>
            <option value="">Not linked</option>
            {gear.map(g => (
              <option key={g.id} value={g.id} disabled={Boolean(g.linkedTo)}>
                {`Strava bike ${g.id} · ${g.rides} rides · ${formatDistance(g.miles, units)} · last ${shortDate(g.lastDate)}`}
                {g.linkedTo ? ` (on ${g.linkedTo})` : ''}
              </option>
            ))}
            {bike.stravaGearId && !linked && <option value={bike.stravaGearId}>Strava bike {bike.stravaGearId} · no saved rides</option>}
          </select>
        </label>
      )}
      <p className="text-[11px] mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
        {counted
          ? 'Wear counts the real distance of this bike’s rides since each part went on.'
          : 'No rides count on this bike yet, so wear is estimated from the odometer (~).'}
        {linked?.indoorMiles > 0 && ` ${formatDistance(linked.indoorMiles, units)} of its Strava rides were indoors: they count for the drivetrain, not for tyres and brakes.`}
      </p>
    </div>
  )
}
