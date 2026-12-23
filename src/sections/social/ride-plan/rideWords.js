// How a group ride's distances read, in the rider's units.
export const distanceText = (metres, units) =>
  units === 'metric' ? `${(metres / 1000).toFixed(1)} km` : `${(metres / 1609.344).toFixed(1)} mi`
export const climbText = (metres, units) =>
  units === 'metric' ? `${Math.round(metres)} m` : `${Math.round(metres * 3.28084)} ft`
export const routeWords = (route, units) =>
  [distanceText(route.lengthM, units), route.climbM != null && `${climbText(route.climbM, units)} climbing`].filter(Boolean).join(' · ')
export const segmentWords = (segment, units) =>
  [`at ${distanceText(segment.startM, units)}`, `${distanceText(segment.endM - segment.startM, units)} long`,
    segment.grade != null && `${segment.grade.toFixed(1)}%`].filter(Boolean).join(' · ')
