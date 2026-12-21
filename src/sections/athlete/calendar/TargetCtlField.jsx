import Locked from '../../../components/Locked'
import { useFeature } from '../../../hooks/useTier'
import { CTL_PATH, ctlPath, rampCheck, suggestTarget } from '../../../lib/ctlPath'

const muted = { color: 'var(--color-text-muted)' }
const shortDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const LEVEL_COLOR = { steep: 'var(--color-bad-text)', ambitious: 'var(--color-medium-text)', down: 'var(--color-medium-text)', ok: 'var(--color-text-muted)' }

// Target fitness (CTL) for the goal race (CIQ-184): a number with the suggested one, the path
// it makes and how steep it is. Used when adding a plan and from the plan bar. value: the typed
// target (string); ctl: today's CTL (null before there are rides); race: { name, date } | null;
// taper: days (taperDays()).
export default function TargetCtlField({ value, onChange, ctl, today, race, taper }) {
  const gate = useFeature('targetCtl')
  if (!gate.ready) return null
  if (!gate.can) return <Locked compact feature="targetCtl" note="Set a target fitness (CTL) for your goal race" />
  if (!race) return <p className="text-[12px]" style={muted}>Pick a goal event to set a target fitness (CTL) for it.</p>
  if (ctl == null) return <p className="text-[12px]" style={muted}>A target fitness (CTL) needs your rides: once a few weeks are in, set one from the plan.</p>
  const suggested = suggestTarget({ ctl, today, raceDate: race.date, taper })
  if (suggested == null) return null
  const path = value === '' ? null : ctlPath({ ctl, today, target: value, raceDate: race.date, taper })
  const ramp = rampCheck(path)
  return (
    <div className="flex flex-col gap-1.5 text-[13px]">
      <label className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Target fitness (CTL)</span>
        <input type="number" inputMode="numeric" min="5" max="180" value={value} placeholder={String(suggested)} onChange={e => onChange(e.target.value)}
          className="data-value w-20 min-h-[36px] rounded-lg px-2 text-[14px]" style={{ border: 'var(--border)', backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }} />
        {String(suggested) !== value && (
          <button type="button" onClick={() => onChange(String(suggested))} className="text-[12px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>Use {suggested}</button>
        )}
        {value !== '' && <button type="button" onClick={() => onChange('')} className="text-[12px]" style={muted}>No target</button>}
      </label>
      <p className="text-[12px]" style={muted}>
        Today <span className="data-value">{Math.round(ctl)}</span>. Suggested <span className="data-value">{suggested}</span>: about {CTL_PATH.SAFE_RAMP} a week of building to {race.name}, a safe ramp.
      </p>
      {value !== '' && !path && <p className="text-[12px]" style={{ color: 'var(--color-bad-text)' }}>Enter a CTL from 5 to 180.</p>}
      {path && (
        <>
          <p className="text-[12px]" style={{ color: 'var(--color-text)' }}>
            The path: <span className="data-value">{Math.round(path.startCtl)}</span> today to <span className="data-value">{path.target}</span> by {shortDate(path.peakDate)}, then the taper: about <span className="data-value">{Math.round(path.raceCtl)}</span> on race day.
          </p>
          <p className="text-[12px]" style={{ color: LEVEL_COLOR[ramp.level] }}>{ramp.text}</p>
        </>
      )}
    </div>
  )
}
