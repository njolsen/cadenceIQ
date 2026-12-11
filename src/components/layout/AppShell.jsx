import { Outlet } from 'react-router-dom'
import TopNav from './TopNav'
import FtpBanner from './FtpBanner'
import FeedbackButton from '../FeedbackButton'

export default function AppShell() {
  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--color-bg)' }}>
      <TopNav />
      <FtpBanner />
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
      <FeedbackButton />
    </div>
  )
}
