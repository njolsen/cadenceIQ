import { ELSEWHERE } from './coachText'

// The coach chat while the coach can't answer (CIQ-72): why, and where in the app to look
// instead. status: loadCoachStatus(); onGo(key): opens that place (ELSEWHERE keys).
export default function CoachOff({ status, onGo }) {
  const limit = status?.reason === 'daily' || status?.reason === 'monthly'
  return (
    <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--color-bg)' }}>
      <div>
        <p className="text-sm font-semibold">{limit ? 'The coach is resting for now' : "The coach isn't switched on yet"}</p>
        <p className="text-[13px] mt-1" style={{ color: 'var(--color-text-muted)' }}>
          {limit ? `${status.message}.` : "Asking questions about your training comes once the AI coach is switched on. Everything it would read is already in the app:"}
        </p>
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
