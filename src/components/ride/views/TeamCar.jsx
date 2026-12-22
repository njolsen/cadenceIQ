import { CAR } from '../../../lib/ride/intervals'
import TeamCarArt from './TeamCarArt'

// The team car drives past across the whole screen with a shout from the window (CIQ-233), over
// the view but never in the way of a tap. With reduced motion it sits still while the shout shows.
export default function TeamCar({ shout }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 overflow-hidden pointer-events-none pb-2">
      <div key={shout.text} role="status" className="ciq-drive relative flex flex-col items-center" style={{ animationDuration: `${CAR.DRIVE_S}s`, width: 'clamp(300px, 44vw, 500px)' }}>
        <p className="rounded-lg px-4 py-2 text-[18px] sm:text-[24px] font-semibold text-center shadow-lg"
          style={{ backgroundColor: 'var(--color-white)', color: 'var(--color-navy)' }}>{shout.text}</p>
        <TeamCarArt />
      </div>
    </div>
  )
}
