import { useId } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { clock } from '../../lib/ride/ride'
import { ctlStyle, dim, shade } from './rideStyle'

const BODY = 'M10 26 Q10 21 15 21 H45 Q50 21 50 26 V44 Q50 48 47 50 Q44 52 44 56 Q44 60 47 62 Q50 64 50 68 V98 Q50 104 44 104 H16 Q10 104 10 98 V68 Q10 64 13 62 Q16 60 16 56 Q16 52 13 50 Q10 48 10 44 Z'
const TOP = 24, BOTTOM = 104

// The fuel tracker (CIQ-226): a bottle that fills to the grams the rider should be at by now, with a
// line at each time to eat. A workout fills one bottle; a free ride fills one an hour. Nothing to log.
export default function FuelTracker({ fuel }) {
  const clip = useId()
  if (!fuel.bottle) return null
  const { fill, doses, bottle, grams } = fuel.bottle
  const at = share => BOTTOM - share * (BOTTOM - TOP)
  const eat = Boolean(fuel.reminder)
  return (
    <section aria-label="Fuel" className="rounded-2xl px-4 py-3 flex items-center gap-4" style={shade}>
      <svg viewBox="0 0 60 110" className="h-[92px] shrink-0" role="img" aria-label={`Fuel bottle: ${fuel.byNow} g by now`}>
        <defs><clipPath id={clip}><path d={BODY} /></clipPath></defs>
        <path d="M24 4 H36 V10 H24 Z M18 11 H42 Q46 11 46 15 V20 H14 V15 Q14 11 18 11 Z" fill="rgb(var(--rgb-white) / 0.5)" />
        <path d={BODY} fill="rgb(var(--rgb-white) / 0.08)" />
        <g clipPath={`url(#${clip})`}>
          <rect x="0" width="60" height="110" fill="var(--color-blue)" className={eat ? 'motion-safe:animate-pulse' : ''}
            style={{ transform: `translateY(${at(fill)}px)`, transition: 'transform 1s linear' }} />
          {doses.map(d => <line key={d} x1="10" x2={d <= fill ? 50 : 28} y1={at(d)} y2={at(d)} stroke={`rgb(var(--rgb-white) / ${d <= fill ? 0.85 : 0.4})`} strokeWidth="1.5" />)}
        </g>
        <path d={BODY} fill="none" stroke="rgb(var(--rgb-white) / 0.55)" strokeWidth="2" />
      </svg>
      <div className="flex-1 min-w-0">
        <p className="text-[12px]" style={dim}>You should be at</p>
        <p className="data-value font-semibold leading-none text-[40px] mt-0.5" style={{ color: 'var(--color-white)' }}>
          {fuel.byNow}<span className="text-[15px] font-normal ml-1" style={dim}>g of carbs</span>
        </p>
        <p className="data-value text-[13px] mt-1.5" style={dim}>
          {eat ? `Eat ${fuel.grams} g now` : `Next ${fuel.grams} g in ${clock(fuel.nextIn)}`} · {fuel.rate} g an hour · {bottle > 1 ? `bottle ${bottle}, ` : ''}{grams} g to the top
        </p>
      </div>
      <button onClick={fuel.toggleSound} className="rounded-md p-2 self-start" style={ctlStyle}
        aria-label={fuel.sound ? 'Mute fuel reminders' : 'Sound on for fuel reminders'} aria-pressed={!fuel.sound}>
        {fuel.sound ? <Bell size={16} strokeWidth={1.75} /> : <BellOff size={16} strokeWidth={1.75} />}
      </button>
    </section>
  )
}
