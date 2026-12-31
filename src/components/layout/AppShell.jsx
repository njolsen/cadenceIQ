import { Outlet } from 'react-router-dom'
import TopNav from './TopNav'
import FtpBanner from './FtpBanner'
import RateLimitNotice from './RateLimitNotice'
import FeedbackButton from '../FeedbackButton'
import TourGate from '../tour/TourGate'
import { DevicesProvider } from '../../context/DevicesContext'
import RideGate from '../ride/RideGate'
import BottomTabBar from './BottomTabBar'
import { APP_LAYOUT } from '../../lib/native'

export default function AppShell() {
  return (
    // The trainer and sensors stay connected across pages (CIQ-198); the ride view uses them (CIQ-199).
    <DevicesProvider>
    <div className="app-shell h-screen flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--color-bg)' }}>
      <TopNav />
      <FtpBanner />
      <RateLimitNotice />
      {/* A stable scrollbar gutter: pages that scroll and pages that don't line up the same (CIQ-121). */}
      {/* On a phone the website's Feedback pill floats over the page, so the page ends above it (CIQ-332) */}
      <main className={`flex-1 overflow-auto ${APP_LAYOUT ? '' : 'pb-16 sm:pb-0'}`} style={{ scrollbarGutter: 'stable' }}>
        <Outlet />
      </main>
      {/* The iPhone app (CIQ-306): the pages as tabs at the bottom; Feedback lives in the avatar menu */}
      {APP_LAYOUT && <BottomTabBar />}
      <FeedbackButton pill={!APP_LAYOUT} />
      <TourGate />
      {/* The ride view, opened by Ride it on a planned workout (CIQ-199) */}
      <RideGate />
    </div>
    </DevicesProvider>
  )
}
