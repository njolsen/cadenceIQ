// Climbing in the rider's units: metres or feet.
export const climbText = (metres, units) => (units === 'imperial' ? `${Math.round(metres * 3.28084)} ft` : `${Math.round(metres)} m`)
