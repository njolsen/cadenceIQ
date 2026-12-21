import { Bell, BellOff } from 'lucide-react'
import { clock } from '../../lib/ride/ride'

const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }
const btn = 'rounded-md px-3 py-1.5 text-[13px] font-medium'
const ghost = { color: 'var(--color-white)', border: '1px solid rgb(var(--rgb-white) / 0.24)' }
const TONE = { 'on track': 'var(--color-good)', ahead: 'var(--color-good)', behind: 'var(--color-medium)' }

// The fuel line under the zones: eaten vs where you should be by now, how that's going, the next
// reminder, a quick Ate N g and the chime on / off. Hidden for a ride with no fuel target. Following
// a lab test (CIQ-217), the rate is the band the rider is in now.
export default function RideFuel({ fuel }) {
  if (!(fuel.rate > 0)) return null
  return (
    <div className="rounded-md px-3 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }}>
      <p className="text-[13px] font-medium" style={{ color: 'var(--color-white)' }}>Fuel</p>
      <p className="text-[13px]" style={dim} aria-label="Carbs eaten">
        <span className="data-value text-[20px] font-semibold" style={{ color: 'var(--color-white)' }}>{fuel.eaten}</span>
        <span className="data-value"> of {fuel.shouldHave} g by now</span>
        <span className="ml-1">· {fuel.rate} g an hour{fuel.band ? ` now, ${fuel.band}` : ''}</span>
      </p>
      {fuel.status && <p className="text-[13px] font-semibold" style={{ color: TONE[fuel.status] }}>{fuel.status === 'on track' ? 'On track' : fuel.status === 'ahead' ? 'Ahead' : 'Behind'}</p>}
      {fuel.nextIn != null && !fuel.reminder && <p className="data-value text-[13px]" style={dim}>Next in {clock(fuel.nextIn)}</p>}
      <span className="flex items-center gap-2 ml-auto">
        <button onClick={fuel.ate} className={btn} style={ghost}>Ate {fuel.grams} g</button>
        <button onClick={fuel.toggleSound} className={`${btn} px-2`} style={ghost}
          aria-label={fuel.sound ? 'Mute fuel reminders' : 'Sound on for fuel reminders'} aria-pressed={!fuel.sound}>
          {fuel.sound ? <Bell size={16} strokeWidth={1.75} /> : <BellOff size={16} strokeWidth={1.75} />}
        </button>
      </span>
    </div>
  )
}
