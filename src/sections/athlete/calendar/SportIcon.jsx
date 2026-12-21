import { Moon, PersonStanding } from 'lucide-react'

function BikeIcon({ size = 11, color = 'currentColor' }) {
  const s = { stroke: color }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', overflow: 'visible' }}>
      <circle cx="6" cy="17" r="4.5" style={{ ...s, strokeWidth: 2 }}/>
      <circle cx="18" cy="17" r="4.5" style={{ ...s, strokeWidth: 2 }}/>
      <path d="M6,17 L11,17 L8.5,9 L6,17" style={{ fill: color, stroke: color, strokeWidth: 0.5 }}/>
      <line x1="8.5" y1="9" x2="16" y2="9" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="11" y1="17" x2="17" y2="12" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="17" y1="12" x2="18" y2="17" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="8.5" y1="9" x2="8.5" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="6" y1="6" x2="11" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="16" y1="9" x2="16" y2="6" style={{ ...s, strokeWidth: 2 }}/>
      <line x1="14" y1="6" x2="19" y2="6" style={{ ...s, strokeWidth: 2 }}/>
    </svg>
  )
}

function DumbbellIcon({ size = 11, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', fill: color }}>
      <rect x="1" y="7" width="3" height="6" rx="1"/>
      <rect x="4" y="8.5" width="4" height="3" rx="0.5"/>
      <rect x="8" y="9" width="4" height="2" rx="0.5"/>
      <rect x="12" y="8.5" width="4" height="3" rx="0.5"/>
      <rect x="16" y="7" width="3" height="6" rx="1"/>
    </svg>
  )
}

function FlagIcon({ size = 11, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', fill: color }}>
      <rect x="3" y="2" width="2" height="16" rx="1"/>
      <path d="M5 2 L17 2 L17 10 L5 10 Z"/>
      <rect x="5" y="2" width="4" height="4" style={{ fill: 'white' }}/>
      <rect x="9" y="6" width="4" height="4" style={{ fill: 'white' }}/>
      <rect x="13" y="2" width="4" height="4" style={{ fill: 'white' }}/>
    </svg>
  )
}

function CalendarIcon({ size = 11, color = 'currentColor' }) {
  const s = { stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle', overflow: 'visible' }}>
      <rect x="3" y="4" width="18" height="18" rx="2" style={s} />
      <line x1="16" y1="2" x2="16" y2="6" style={s} />
      <line x1="8" y1="2" x2="8" y2="6" style={s} />
      <line x1="3" y1="10" x2="21" y2="10" style={s} />
    </svg>
  )
}

export default function SportIcon({ sport, type, size = 11, color }) {
  const s = (sport || type || '').toLowerCase()
  if (s.includes('cycling') || s.includes('bike') || s.includes('virtual') || s.includes('ride')) {
    return <BikeIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s.includes('gym') || s.includes('strength') || s.includes('weight')) {
    return <DumbbellIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s === 'rest') {
    return <Moon size={size} color={color ?? 'currentColor'} strokeWidth={2} aria-hidden="true" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle' }} />
  }
  if (s.includes('mobility')) {
    return <PersonStanding size={size} color={color ?? 'currentColor'} strokeWidth={2} aria-hidden="true" style={{ display: 'inline', flexShrink: 0, verticalAlign: 'middle' }} />
  }
  if (s.includes('event') || s.includes('race') || s.includes('flag')) {
    return <FlagIcon size={size} color={color ?? 'currentColor'} />
  }
  if (s.includes('plan')) {
    return <CalendarIcon size={size} color={color ?? 'currentColor'} />
  }
  return null
}
