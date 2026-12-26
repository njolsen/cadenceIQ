import { useState } from 'react'
import { forecastText } from './raceForecast.js'
import Locked from '../../../components/Locked'
import { useFeature } from '../../../hooks/useTier'

const TONE = {
  good: { color: 'var(--color-good-text)', rgb: '--rgb-good' },
  fatigued: { color: 'var(--color-medium-text)', rgb: '--rgb-medium' },
  fresh: { color: 'var(--color-medium-text)', rgb: '--rgb-medium' },
  unknown: { color: 'var(--color-text-muted)', rgb: '--rgb-ink' },
}

// A race's projected form on race morning (CIQ-37): a line coloured by whether it's on target,
// which opens the why and what to change. forecast: one of raceForecasts(), or undefined.
export default function RaceForecast({ forecast }) {
  const [open, setOpen] = useState(false)
  const gate = useFeature('raceForecast')
  const text = forecastText(forecast)
  if (!text || !gate.ready) return null
  if (!gate.can) return <div className="mb-2.5"><Locked compact feature="raceForecast" note="Projected form on race morning" /></div>
  const tone = TONE[forecast.status]
  return (
    <div className="mb-2.5">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left"
        style={{ backgroundColor: `rgb(var(${tone.rgb}) / 0.08)` }}>
        <span className="text-[11px]">
          <span style={{ color: 'var(--color-text-muted)' }}>Projected: </span>
          <span className="font-semibold" style={{ color: tone.color }}>{text.headline}</span>
        </span>
        <span className="text-[10px]" style={{ color: 'var(--color-text-muted)' }}>{open ? 'Less' : 'Why?'}</span>
      </button>
      {open && (
        <p className="text-[11px] mt-1.5 px-1 leading-snug" style={{ color: 'var(--color-text-muted)' }}>
          {text.detail} Projected from your fitness today and the training planned before it (sessions on the calendar, else your season plan&apos;s weekly targets; days with neither count as rest).
        </p>
      )}
    </div>
  )
}
