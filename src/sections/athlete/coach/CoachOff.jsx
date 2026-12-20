import { ELSEWHERE } from './coachText'
import AllowanceMeter from '../../../components/AllowanceMeter'

const TITLE = {
  allowance: "You've used this month's questions",
  daily: 'The coach is resting for now',
  monthly: 'The coach is resting for now',
}

// The coach chat while the coach can't answer (CIQ-72): why, and where in the app to look
// instead. At the rider's own allowance (CIQ-160) it says when the questions come back and
// which plan has more; the rules-written coach on the Overview keeps working either way.
// status: loadCoachStatus(); onGo(key): opens that place (ELSEWHERE keys).
export default function CoachOff({ status, onGo }) {
  const title = TITLE[status?.reason]
  return (
    <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--color-bg)' }}>
      <div>
        <p className="text-sm font-semibold">{title ?? "The coach isn't switched on yet"}</p>
        <p className="text-[13px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
          {status?.reason === 'allowance'
            ? "The coach's take on the Overview, in CadenceIQ's own words, and everything below still work:"
            : title ? `${status.message}.` : "Asking questions about your training comes once the AI coach is switched on. Everything it would read is already in the app:"}
        </p>
        {status?.reason === 'allowance' && status.allowance && <div className="mt-2"><AllowanceMeter allowance={status.allowance} tier={status.tier} /></div>}
      </div>
      <ul className="flex flex-col gap-1">
        {ELSEWHERE.map(e => (
          <li key={e.key}>
            <button onClick={() => onGo(e.key)} className="w-full text-left rounded-xl px-3 py-2 hover:bg-surface transition-colors">
              <span className="text-sm font-semibold" style={{ color: 'var(--color-blue-text)' }}>{e.label} →</span>
              <span className="block text-[12px]" style={{ color: 'var(--color-text-muted)' }}>{e.why}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
