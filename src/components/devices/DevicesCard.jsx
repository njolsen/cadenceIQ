import { useEffect, useState } from 'react'
import { useDevices } from '../../context/DevicesContext'
import { useProfile } from '../../context/ProfileContext'
import { KINDS, UNSUPPORTED } from '../../lib/ble/devices'
import DeviceRow from './DeviceRow'
import PowerMatch from './PowerMatch'
import TrainerCalibration from './TrainerCalibration'

const muted = { color: 'var(--color-text-muted)' }
// A spin-down needs a connected trainer that takes commands and says it can (or hasn't said yet).
const canCalibrate = t => t?.state === 'connected' && t.control && t.features?.spinDown !== false

// Trainer and sensors (CIQ-198), the first step of the ride view (CIQ-199): connect a smart trainer, heart-rate strap, power meter
// and cadence sensor over Bluetooth and see their numbers live. Browsers that can't (Safari on
// iPhone / iPad) get a note instead of buttons. A connected trainer that calibrates gets its spin-down
// under its row; with a power meter too, Power match (CIQ-202).
export default function DevicesCard() {
  const { support, on, simulated, devices, remembered, connect, retry, disconnect, forget } = useDevices()
  const { profile } = useProfile()
  const [now, setNow] = useState(() => Date.now())
  const anyLive = Object.keys(devices).length > 0

  useEffect(() => {
    if (!anyLive) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [anyLive])

  return (
    <section aria-label="Trainer and sensors" className="space-y-2.5">
      <div>
        <p className="section-title">
          Trainer and sensors
          {simulated && <span className="ml-2 text-[11px] font-normal px-1.5 py-0.5 rounded" style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text-muted)' }}>Simulated devices</span>}
        </p>
        <p className="text-[11px] mt-0.5" style={muted}>
          Connect over Bluetooth to ride workouts in CadenceIQ. Readings stay on this device. Many trainers take one app at a time, so close Zwift or other apps first.
        </p>
      </div>
      {!support.ok ? (
        <p className="text-[12px] rounded-lg p-3 leading-snug" style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}>{UNSUPPORTED[support.reason]}</p>
      ) : (
        <>
          {!on && <p className="text-[12px]" style={{ color: 'var(--color-medium-text)' }}>Bluetooth is off on this device. Turn it on, then connect.</p>}
          <ul className="flex flex-col gap-2.5">
            {KINDS.map(k => (
              <DeviceRow key={k.key} kind={k} device={devices[k.key]} saved={remembered[k.key]} now={now} units={profile.units}
                onConnect={connect} onRetry={retry} onDisconnect={disconnect} onForget={forget}>
                {k.key === 'trainer' && canCalibrate(devices.trainer) && <TrainerCalibration trainer={devices.trainer} />}
              </DeviceRow>
            ))}
          </ul>
          {devices.trainer?.state === 'connected' && devices.power?.state === 'connected' && devices.trainer.control && <PowerMatch />}
        </>
      )}
    </section>
  )
}
