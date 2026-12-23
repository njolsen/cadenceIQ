import { Check } from 'lucide-react'
import { useDevices } from '../../context/DevicesContext'
import { useProfile } from '../../context/ProfileContext'
import { CALIBRATION_STEPS, calibrating, calibrationStep, calibrationText } from '../../lib/ble/calibration'
import { speedFromKmh, speedUnit } from '../../lib/units'

const muted = { color: 'var(--color-text-muted)' }
const btn = 'min-h-[32px] text-[12px] px-3 rounded font-semibold'
const blue = { backgroundColor: 'rgb(var(--rgb-blue) / 0.10)', color: 'var(--color-blue-text)', border: '0.5px solid rgb(var(--rgb-blue) / 0.25)' }
const ghost = { color: 'var(--color-text-muted)', border: 'var(--border)' }

// Spin-down calibration under the trainer's row (CIQ-202): when the rider chooses or the trainer asks,
// with the trainer's own steps (speed up, stop pedaling, done) and its speed live. trainer =
// useDevices().devices.trainer (connected, takes commands).
export default function TrainerCalibration({ trainer }) {
  const { calibrate, skipCalibration, clearCalibration } = useDevices()
  const { profile } = useProfile()
  const c = trainer.calibration
  const unit = speedUnit(profile.units)
  const speed = kmh => speedFromKmh(kmh, profile.units)
  const at = calibrationStep(c)
  const busy = calibrating(c)
  const asked = c?.step === 'requested'
  return (
    <section aria-label="Calibration" className="mt-3 pt-3 space-y-2" style={{ borderTop: 'var(--border)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold">Calibration</p>
          <p role={c ? 'status' : undefined} className="text-[12px] leading-snug" style={asked ? { color: 'var(--color-medium-text)' } : c?.step === 'failed' ? { color: 'var(--color-bad-text)' } : muted}>
            {calibrationText(c, speed, unit)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          {!busy && c?.step !== 'done' && <button onClick={calibrate} className={btn} style={blue}>{c?.step === 'failed' ? 'Try again' : asked ? 'Calibrate now' : 'Calibrate'}</button>}
          {asked && <button onClick={skipCalibration} className={btn} style={ghost}>Not now</button>}
          {(c?.step === 'done' || c?.step === 'failed') && <button onClick={clearCalibration} className="text-[11px] underline" style={muted}>Close</button>}
        </div>
      </div>
      {(busy || c?.step === 'done') && (
        <ol aria-label="Calibration steps" className="space-y-1">
          {CALIBRATION_STEPS.map((s, i) => {
            const done = at > i || c?.step === 'done'
            const now = at === i && c?.step !== 'done'
            return (
              <li key={s.key} aria-current={now ? 'step' : undefined} className="flex items-center gap-2 text-[12px]" style={now ? { fontWeight: 600 } : done ? muted : { color: 'var(--color-faint)' }}>
                <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: done ? 'var(--color-good-text)' : now ? 'var(--color-blue-text)' : 'rgb(var(--rgb-ink) / 0.08)', color: 'var(--color-white)' }}>
                  {done ? <Check size={11} strokeWidth={2.5} /> : <span className="text-[10px]">{i + 1}</span>}
                </span>
                {s.label}
                {now && s.key === 'speed up' && trainer.reading?.speedKmh != null && <span className="data-value font-normal" style={muted}>· now {speed(trainer.reading.speedKmh)} {unit}</span>}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
