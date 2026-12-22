import { ChartLine, LayoutGrid, Mountain, Timer } from 'lucide-react'
import DashboardView from './DashboardView'
import IntervalView from './IntervalView'
import PlanView from './PlanView'
import TerrainView from './TerrainView'

// The ways to look at a ride (CIQ-229), in the order of the switch. freeLabel: on a free ride.
export const VIEWS = [
  { key: 'dashboard', label: 'Dashboard', Icon: LayoutGrid, View: DashboardView },
  { key: 'interval', label: 'Interval', freeLabel: 'Lap', Icon: Timer, View: IntervalView },
  { key: 'plan', label: 'You vs plan', freeLabel: 'Power', Icon: ChartLine, View: PlanView },
  { key: 'terrain', label: 'Terrain', Icon: Mountain, View: TerrainView },
]

const KEY = 'ciq_ride_view'
export const savedView = () => {
  const key = localStorage.getItem(KEY)
  return VIEWS.some(v => v.key === key) ? key : 'dashboard'
}
export const saveView = key => localStorage.setItem(KEY, key)
