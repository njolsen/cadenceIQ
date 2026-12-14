import { fmtDurShort } from './workoutMath'

// − value + buttons for one number in a block.
export default function Stepper({ val, onDec, onInc, suffix = 'm', minW = 'w-8', isDur = false }) {
  return (
    <div className="flex items-center gap-0.5">
      <button onClick={onDec} className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)', fontSize: 12 }}>−</button>
      <span className={`data-value text-xs font-semibold ${minW} text-center`}>{isDur ? fmtDurShort(val) : `${val}${suffix}`}</span>
      <button onClick={onInc} className="w-5 h-5 rounded-full flex items-center justify-center"
        style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)', fontSize: 12 }}>+</button>
    </div>
  )
}
