// Where a component sits on the garage's bike drawing (BikeDiagram.jsx, viewBox 0 0 300 170):
// matched by name, first rule wins. Components with no matching rule stay off the drawing
// (they're still in the list below it).

export const DRAWING = {
  rearHub: [70, 112], frontHub: [232, 112], wheelR: 46, bb: [140, 118],
  seatTop: [124, 52], headTop: [208, 50], headBottom: [214, 72], saddle: [116, 44], bars: [222, 40],
}

const RULES = [
  [/front.*(tyre|tire)|(tyre|tire).*front/i, [270, 88]],
  [/(tyre|tire)/i,                             [32, 88]],    // rear, trainer tyre, or unnamed
  [/cassette|freewheel/i,                      DRAWING.rearHub],
  [/rear derail/i,                             [74, 134]],
  [/front derail/i,                            [132, 100]],
  [/chain(?!ring)|drive belt|belt/i,           [104, 128]],
  [/chainring|crank|bottom bracket|\bbb\b|power meter/i, DRAWING.bb],
  [/pedal|cleat/i,                             [150, 140]],
  [/rear.*brake|brake.*rear/i,                 [82, 70]],
  [/brake|rotor|resistance/i,                  [226, 74]],   // front brake, disc or rim
  [/fork|headset/i,                            [220, 92]],
  [/cable|housing|hose/i,                      [172, 86]],
  [/bar tape|handlebar|grip|cockpit|aero bar|shifter|lever/i, DRAWING.bars],
  [/saddle|seatpost|seat post/i,               DRAWING.saddle],
]

// components → [{ id, name, x, y }]; two parts on one spot are nudged apart so both show.
export function diagramSpots(components) {
  const spots = []
  for (const c of components) {
    const rule = RULES.find(([re]) => re.test(c.name))
    if (!rule) continue
    let [x, y] = rule[1]
    while (spots.some(s => Math.abs(s.x - x) < 9 && Math.abs(s.y - y) < 9)) y += 12
    spots.push({ id: c.id, name: c.name, x, y })
  }
  return spots
}
