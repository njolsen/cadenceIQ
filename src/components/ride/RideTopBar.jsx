import { Menu, X } from 'lucide-react'
import Logo from '../Logo'
import { ctl, ctlStyle, dim } from './rideStyle'
import { VIEWS } from './views'

// The ride screen's top bar (CIQ-227 / CIQ-229): the logo, what's being ridden, the views to switch
// between (1–4 on a keyboard, RideView), the menu (devices, workout) and End ride.
export default function RideTopBar({ name, view, open, onView, onMenu, onEnd }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 sm:px-6 pt-3">
      <span className="sm:hidden"><Logo onDark markOnly height={24} /></span>
      <span className="hidden sm:block"><Logo onDark height={24} /></span>
      <p className="flex-1 min-w-0 text-[13px] font-medium truncate" style={dim}>{name}</p>
      <div className="order-last md:order-none basis-full md:basis-auto flex rounded-full overflow-hidden" role="group" aria-label="View"
        style={{ border: '1px solid rgb(var(--rgb-white) / 0.14)' }}>
        {VIEWS.map(({ key, label, freeLabel, Icon }) => (
          <button key={key} onClick={() => onView(key)} aria-pressed={view === key}
            className="flex-1 md:flex-none flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-[12px] sm:text-[13px] font-medium whitespace-nowrap"
            style={view === key ? { backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' } : { color: 'rgb(var(--rgb-white) / 0.78)' }}>
            <Icon size={15} strokeWidth={1.75} aria-hidden="true" className="hidden sm:block" />{open ? freeLabel ?? label : label}
          </button>
        ))}
      </div>
      <button onClick={onMenu} className={ctl} style={{ ...ctlStyle, paddingBlock: 6 }} aria-haspopup="dialog"><Menu size={16} strokeWidth={1.75} /> Menu</button>
      <button onClick={onEnd} aria-label="End ride" className="w-8 h-8 rounded-full flex items-center justify-center" style={ctlStyle}>
        <X size={16} strokeWidth={1.75} />
      </button>
    </div>
  )
}
