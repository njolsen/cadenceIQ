import { Outlet } from 'react-router-dom'
import TopNav from './TopNav'
import FtpBanner from './FtpBanner'
import RateLimitNotice from './RateLimitNotice'
import FeedbackButton from '../FeedbackButton'
import TourGate from '../tour/TourGate'
import { DevicesProvider } from '../../context/DevicesContext'

export default function AppShell() {
  return (
    // The trainer and sensors stay connected across pages (CIQ-198).
    <DevicesProvider>
    <div className="h-screen flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--color-bg)' }}>
      <TopNav />
      <FtpBanner />
      <RateLimitNotice />
      {/* A stable scrollbar gutter: pages that scroll and pages that don't line up the same (CIQ-121). */}
      <main className="flex-1 overflow-auto" style={{ scrollbarGutter: 'stable' }}>
        <Outlet />
      </main>
      <FeedbackButton />
      <TourGate />
    </div>
    </DevicesProvider>
  )
}
