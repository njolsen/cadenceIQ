const WHITE = 'var(--color-white)', NAVY = 'var(--color-navy)', BLUE = 'var(--color-blue)', PINK = 'var(--color-pink)'
const GREY = 'var(--color-faint)', DARK = 'var(--color-icon)'

// A bike standing on the roof rack: two wheels and a frame, its saddle and bars.
function RoofBike({ x, color }) {
  return (
    <g transform={`translate(${x} 0)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke={WHITE} strokeWidth="2.4"><circle cx="0" cy="38" r="15" /><circle cx="50" cy="38" r="15" /></g>
      <path d="M0 38 L14 18 L40 18 L23 38 Z M14 18 L23 38 M40 18 L50 38 M14 18 L12 11 M40 18 L38 9" stroke={color} strokeWidth="3" />
      <path d="M7 10 H18 M36 9 H45 Q49 10 46 15" stroke={WHITE} strokeWidth="2.6" />
    </g>
  )
}

function Wheel({ x }) {
  return (
    <g transform={`translate(${x} 150)`}>
      <circle r="23" fill={NAVY} stroke={GREY} strokeWidth="2" />
      <g className="motion-safe:animate-spin" style={{ animationDuration: '0.7s' }}>
        <circle r="13" fill={WHITE} />
        <path d="M0 -12 V12 M-12 0 H12 M-8.5 -8.5 L8.5 8.5 M8.5 -8.5 L-8.5 8.5" stroke={DARK} strokeWidth="2.6" />
        <circle r="4" fill={PINK} />
      </g>
    </g>
  )
}

// A race team's estate car from the side, facing right, drawn in code: our own colours and name,
// no real team's. Roof rack with bikes and a spare wheel, a sports director leaning out to shout.
export default function TeamCarArt() {
  return (
    <svg viewBox="0 0 320 178" className="w-full h-auto" aria-hidden="true">
      {/* roof rack and what's on it */}
      <RoofBike x={52} color={PINK} />
      <RoofBike x={124} color={BLUE} />
      <circle cx="194" cy="42" r="13" fill="none" stroke={WHITE} strokeWidth="2.4" />
      <path d="M36 57 H204 M52 57 V66 M120 57 V66 M188 57 V66" stroke={GREY} strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M46 66 L40 34" stroke={GREY} strokeWidth="1.6" />
      {/* body */}
      <path d="M10 146 L11 108 Q13 96 22 90 L38 70 Q42 65 50 65 H188 Q198 65 206 72 L236 99 L288 108 Q310 113 311 128 L312 142 Q312 150 302 150 H281 A27 27 0 0 0 227 150 H101 A27 27 0 0 0 47 150 H16 Q10 150 10 146 Z"
        fill={WHITE} stroke={GREY} strokeWidth="1.5" />
      {/* windows */}
      <path d="M34 97 L48 75 Q50 73 54 73 H92 V97 Z M99 73 H146 V97 H99 Z M153 73 H186 Q193 73 199 78 L221 97 H153 Z" fill={NAVY} />
      <path d="M58 75 L44 95 M110 75 L101 95" stroke={WHITE} strokeWidth="2" opacity="0.25" />
      <circle cx="167" cy="87" r="8" fill={DARK} />
      {/* livery */}
      <path d="M11 116 L311 125 L312 142 Q312 150 302 150 H281 A27 27 0 0 0 227 150 H101 A27 27 0 0 0 47 150 H16 Q10 150 10 146 Z" fill={BLUE} />
      <path d="M10 108 L150 112 L134 120 L11 116 Z M160 112 L309 121 L311 126 L152 120 Z" fill={PINK} />
      <text x="164" y="142" textAnchor="middle" fontSize="23" fontWeight="700" fill={WHITE} style={{ fontFamily: 'var(--font-data)' }}>CadenceIQ</text>
      {/* doors, handles, mirror, lights, plate */}
      <path d="M96 97 V116 M150 97 V116 M222 100 V116" stroke={NAVY} strokeWidth="1.2" opacity="0.35" fill="none" />
      <path d="M104 104 H116 M158 104 H170" stroke={DARK} strokeWidth="3" strokeLinecap="round" />
      <path d="M218 96 L232 94 Q236 101 229 103 H219 Z" fill={BLUE} />
      <path d="M296 112 L308 117 Q310 121 306 122 L294 118 Z" fill={GREY} />
      <rect x="10" y="100" width="7" height="14" rx="2" fill={PINK} />
      <rect x="11" y="131" width="22" height="9" rx="1.5" fill={WHITE} />
      {/* the sports director leaning out with a megaphone */}
      <path d="M112 97 Q112 80 126 79 Q140 80 141 97 Z" fill={BLUE} />
      <circle cx="127" cy="72" r="9" fill={GREY} />
      <path d="M118 70 Q119 61 129 62 Q137 63 137 70 L144 71 H118 Z" fill={PINK} />
      <path d="M136 88 L150 80" stroke={BLUE} strokeWidth="6" strokeLinecap="round" />
      <path d="M146 75 L167 64 V92 L146 83 Z" fill={WHITE} stroke={NAVY} strokeWidth="1.5" />
      <Wheel x={74} /><Wheel x={254} />
    </svg>
  )
}
