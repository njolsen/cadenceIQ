import { useLoad } from '../../hooks/useLoad'
import { loadRoute } from '../../services/groupRideApi'
import PointMapBox from '../../components/PointMapBox'
import { decodeRoute } from '../../lib/route'
import { roundPoint } from '../../lib/geo'
import LocationButtons from './LocationButtons'

const muted = { color: 'var(--color-text-muted)' }

// Where an event starts (CIQ-328): my location, the route's start, or a tap on the map.
export default function StartPicker({ value, onChange, routeId, optional }) {
  const route = useLoad(routeId ?? null, () => loadRoute(routeId))
  const routeStart = route.value ? decodeRoute(route.value.line)[0] : null
  return (
    <fieldset className="space-y-2">
      <legend className="text-[13px] mb-1.5" style={muted}>Start location <span className="text-[12px]">({optional ? 'optional' : 'required'})</span></legend>
      <LocationButtons onPick={onChange}>
        {routeStart && (
          <button type="button" className="btn-ghost text-xs" onClick={() => onChange(roundPoint(routeStart))}>Use the route’s start</button>
        )}
        <span className="text-[13px]" style={muted} data-testid="start-state">{value ? 'Start set. Tap the map to move it.' : 'Or tap the map where it starts.'}</span>
      </LocationButtons>
      <PointMapBox point={value} onPick={p => onChange(roundPoint(p))} />
      <p className="text-[12px]" style={muted}>
        Any signed-in rider searching nearby can see an event with a start location: its details, route, who’s going and results,
        and your first name, last initial and photo. Pick a public meeting place, not your home.
      </p>
    </fieldset>
  )
}
