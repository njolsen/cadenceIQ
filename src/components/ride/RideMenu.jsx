import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { X } from 'lucide-react'
import DevicesCard from '../devices/DevicesCard'
import WorkoutEditor from './WorkoutEditor'

const TABS = [['devices', 'Devices'], ['workout', 'Workout']]

// The menu while riding (CIQ-227): connect, swap or disconnect the trainer and sensors, and change
// the workout. The ride keeps going behind it. tab = the one to open on.
export default function RideMenu({ ride, ftp, tab: first = 'devices', onClose }) {
  const [tab, setTab] = useState(first)
  const close = useRef(null)
  const onKey = useEffectEvent(e => { if (e.key === 'Escape') onClose() })
  useEffect(() => {
    const back = document.activeElement
    close.current?.focus()
    const key = e => onKey(e)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); back?.focus?.() }
  }, [])
  return (
    <div className="fixed inset-0 z-10 flex justify-end">
      <button className="hidden sm:block flex-1 cursor-default" aria-label="Close menu" tabIndex={-1} onClick={onClose} style={{ backgroundColor: 'rgb(var(--rgb-black) / 0.45)' }} />
      <div role="dialog" aria-label="Ride menu" className="w-full sm:w-[440px] h-full overflow-y-auto p-5 space-y-4" style={{ backgroundColor: 'var(--color-surface)' }}>
        <div className="flex items-end justify-between gap-3" style={{ borderBottom: 'var(--border)' }}>
          <div role="tablist" className="flex gap-6">
            {TABS.map(([key, label]) => (
              <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`tab-pill -mb-px ${tab === key ? 'active' : ''}`}>{label}</button>
            ))}
          </div>
          <button ref={close} onClick={onClose} aria-label="Back to the ride" className="p-2 rounded"><X size={18} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} /></button>
        </div>
        {tab === 'devices' ? <DevicesCard /> : <WorkoutEditor ride={ride} ftp={ftp} />}
      </div>
    </div>
  )
}
