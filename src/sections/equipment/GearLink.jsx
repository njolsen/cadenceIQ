const fieldStyle = { border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', color: 'var(--color-text)' }
const shortDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

// Which Strava bike's rides count on this bike (CIQ-22). gear = [{ id, rides, miles,
// indoorMiles, lastDate, linkedTo }] from saved rides (linkedTo: another bike's name);
// onLink(gearId | null) resolves true once saved. Strava only sends the bike's id, so
// each option shows its rides, miles and last ride to recognise it by.
export default function GearLink({ bike, gear, onLink }) {
  const linked = gear.find(g => g.id === bike.stravaGearId)
  return (
    <div className="px-5 py-3" style={{ borderTop: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'var(--color-white)' }}>
      <label className="block">
        <span className="section-title mb-1.5 block">Rides from Strava</span>
        {gear.length === 0 && !bike.stravaGearId ? (
          <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            No saved Strava rides name a bike yet, so wear is estimated from the odometer (~). Pick this bike on your rides in Strava, then Sync now in Settings.
          </p>
        ) : (
          <select className="w-full sm:w-auto max-w-full text-xs rounded-lg px-2 py-1.5 outline-none data-value" style={fieldStyle}
            value={bike.stravaGearId ?? ''}
            onChange={e => onLink(e.target.value || null)}>
            <option value="">Not linked: estimate wear from the odometer</option>
            {gear.map(g => (
              <option key={g.id} value={g.id} disabled={Boolean(g.linkedTo)}>
                {`Strava bike ${g.id} · ${g.rides} rides · ${g.miles.toLocaleString()} mi · last ${shortDate(g.lastDate)}`}
                {g.linkedTo ? ` (on ${g.linkedTo})` : ''}
              </option>
            ))}
            {bike.stravaGearId && !linked && <option value={bike.stravaGearId}>Strava bike {bike.stravaGearId} · no saved rides</option>}
          </select>
        )}
      </label>
      {bike.stravaGearId && (
        <p className="text-[11px] mt-1.5" style={{ color: 'var(--color-text-muted)' }}>
          Wear counts the real distance of this bike&apos;s rides since each part went on, updated with every sync.
          {linked?.indoorMiles > 0 && ` ${linked.indoorMiles.toLocaleString()} mi were indoors: they count for the drivetrain, not for tyres and brakes.`}
        </p>
      )}
    </div>
  )
}
