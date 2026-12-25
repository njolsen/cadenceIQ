import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import TestersCard from './TestersCard'
import FeedbackInbox from './FeedbackInbox'
import ReportedDeals from './ReportedDeals'
import { useAdmin } from '../../hooks/useAdmin'

const OPEN_KEY = 'ciq_settings_admin_open'

// Settings → Admin (CIQ-190): every owner card in one place, after the rider's own sections.
// Rendered only for app_admins, so a rider's Settings is Connections, the coach's memory,
// Your data and Install. Like a repo's settings tab on GitHub: a labelled, collapsible box
// marked "Only you", remembered open or closed per browser.
export default function AdminSection() {
  const admin = useAdmin()
  const [open, setOpen] = useState(() => localStorage.getItem(OPEN_KEY) === '1')
  if (!admin) return null

  function toggle(e) {
    const next = e.currentTarget.open
    setOpen(next)
    localStorage.setItem(OPEN_KEY, next ? '1' : '0')
  }

  return (
    <section aria-label="Admin" className="rounded-md" style={{ border: 'var(--border)' }}>
      <details open={open} onToggle={toggle}>
        <summary className="flex items-center gap-2 px-3 py-2.5 cursor-pointer select-none">
          <ShieldCheck size={15} strokeWidth={1.75} style={{ color: 'var(--color-icon)' }} aria-hidden />
          <span className="section-title">Admin</span>
          <span className="text-[10px] font-medium px-1.5 py-px rounded-full"
            style={{ border: 'var(--border)', color: 'var(--color-text-muted)' }}>Only you</span>
          <span className="text-[11px] ml-auto" style={{ color: 'var(--color-text-muted)' }}>Testers, sign-up, sync, AI spend, feedback, reports</span>
        </summary>
        <div className="px-3 pb-3 pt-1 space-y-4" style={{ borderTop: 'var(--border)' }}>
          <TestersCard />
          <FeedbackInbox />
          <ReportedDeals />
        </div>
      </details>
    </section>
  )
}
