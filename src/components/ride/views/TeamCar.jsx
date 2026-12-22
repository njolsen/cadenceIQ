import { CAR } from '../../../lib/ride/intervals'
import { dim } from '../rideStyle'

// A team car drawn in code (our own, no real team's) that drives past along a road with a shout
// from the window (CIQ-233). With reduced motion it sits still while the shout shows.
export default function TeamCar({ shout }) {
  return (
    <div className="relative h-[96px] overflow-hidden rounded-md" style={{ backgroundColor: 'rgb(var(--rgb-white) / 0.04)' }}>
      <div className="absolute inset-x-0 bottom-3 border-b border-dashed" style={{ borderColor: 'rgb(var(--rgb-white) / 0.25)' }} />
      {shout ? (
        <div key={shout.text} role="status" className="ciq-drive absolute bottom-3 flex flex-col items-center gap-1" style={{ animationDuration: `${CAR.DRIVE_S}s` }}>
          <p className="rounded-md px-2.5 py-1 text-[14px] font-semibold whitespace-nowrap" style={{ backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' }}>{shout.text}</p>
          <svg width="96" height="46" viewBox="0 0 96 46" aria-hidden="true">
            {/* bikes on the roof */}
            <g fill="none" stroke="var(--color-white)" strokeWidth="1.3">
              <circle cx="31" cy="9" r="4" /><circle cx="43" cy="9" r="4" /><circle cx="55" cy="9" r="4" /><circle cx="67" cy="9" r="4" />
              <path d="M31 9 L35 3 L43 9 L37 9 Z M55 9 L59 3 L67 9 L61 9 Z M24 14 H76" />
            </g>
            <path d="M6 36 V24 Q6 21 10 21 L22 20 L30 14 H64 L76 24 L89 27 Q92 28 92 31 V36 Z" fill="var(--color-blue)" />
            <path d="M33 17 H46 V24 H25 Z M50 17 H62 L70 24 H50 Z" fill="var(--color-navy)" />
            <path d="M6 29 H92" stroke="var(--color-pink)" strokeWidth="3" />
            <g fill="var(--color-navy)" stroke="var(--color-white)" strokeWidth="2.5">
              <circle cx="24" cy="37" r="7" /><circle cx="73" cy="37" r="7" />
            </g>
          </svg>
        </div>
      ) : <p className="absolute inset-0 flex items-center justify-center text-[12px]" style={dim}>Team car is on its way</p>}
    </div>
  )
}
