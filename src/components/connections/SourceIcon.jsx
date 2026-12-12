import { Activity, Bike, CalendarDays, CircleDot, HeartPulse, Link, Navigation, Upload, Watch } from 'lucide-react'

// The icon for a source in lib/connections.js (SOURCES[].icon is a name, so the list stays plain data).
const ICONS = { activity: Activity, bike: Bike, calendar: CalendarDays, 'circle-dot': CircleDot, 'heart-pulse': HeartPulse, navigation: Navigation, upload: Upload, watch: Watch }

export default function SourceIcon({ name, size = 18 }) {
  const Icon = ICONS[name] ?? Link
  return <Icon size={size} strokeWidth={1.75} />
}
