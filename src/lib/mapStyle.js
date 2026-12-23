// The map behind a ride's route (CIQ-247): OpenFreeMap's free hosted tiles. One setting, so it
// can move to tiles we host (Protomaps) later; the new host then goes in vercel.json's CSP.
export const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
