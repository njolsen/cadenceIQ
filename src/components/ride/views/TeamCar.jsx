import TeamCarArt from './TeamCarArt'
import { CAR, currentShout } from '../../../lib/ride/intervals'

// The car's size follows the screen, so its road never takes too much of a short one.
const SIZE = { '--car': 'min(clamp(170px, 26vh, 270px), 55vw)' }

// The team car's road (CIQ-233): a strip of its own under the lap screen, so it never covers a
// number or a button. During an effort the car crawls along it with a shout, over the car on a
// phone and trailing it on a wider screen. With reduced motion it sits still while the shout shows.
export default function TeamCar({ ride }) {
  const shout = currentShout(ride)
  return (
    <div className="shrink-0 relative overflow-hidden pointer-events-none h-[calc(var(--car)*0.56+56px)] md:h-[calc(var(--car)*0.56+10px)]" style={SIZE}>
      <div className="absolute inset-x-0 bottom-1.5 border-t-2 border-dashed" style={{ borderColor: 'rgb(var(--rgb-white) / 0.14)' }} />
      {shout && (
        <div key={shout.text} role="status" className="ciq-drive absolute bottom-1 flex flex-col md:flex-row items-center md:gap-3 w-max" style={{ animationDuration: `${CAR.DRIVE_S}s` }}>
          <p className="rounded-lg px-4 py-2 text-[16px] md:text-[22px] font-semibold text-center whitespace-nowrap"
            style={{ backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' }}>{shout.text}</p>
          <div style={{ width: 'var(--car)' }}><TeamCarArt /></div>
        </div>
      )}
    </div>
  )
}
