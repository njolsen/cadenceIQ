import { kindLabel, speedWords } from './groups'

const TAG = {
  race: { backgroundColor: 'rgb(var(--rgb-pink) / 0.1)', color: 'var(--color-pink-text)' },
  ride: { backgroundColor: 'rgb(var(--rgb-blue) / 0.1)', color: 'var(--color-blue-text)' },
}
const PLAIN = { backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' }
const chip = 'inline-flex items-center rounded px-1.5 py-0.5 text-[12px] font-semibold'

// What an event is and how hard and fast it'll be (CIQ-270).
export default function EventTags({ event, units }) {
  const speed = speedWords(event, units)
  const effort = [event.category, speed].filter(Boolean).join(' · ')
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className={chip} style={TAG[event.kind] ?? PLAIN}>{kindLabel(event.kind)}</span>
      {effort && (
        <span className={`${chip} data-value`} style={PLAIN} title="Intensity (A is hardest) and likely speed">{effort}</span>
      )}
    </span>
  )
}
