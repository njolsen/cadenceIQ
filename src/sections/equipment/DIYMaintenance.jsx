import { Wrench } from 'lucide-react'
// Links to YouTube searches for common maintenance jobs.
const DIY_TASKS = [
  { title: 'Fix a flat — tube',        query: 'how+to+fix+flat+tube+road+bike' },
  { title: 'Fix a flat — tubeless',    query: 'how+to+fix+tubeless+flat+bike+tire' },
  { title: 'Replace a chain',          query: 'how+to+replace+bike+chain+road' },
  { title: 'Replace a cassette',       query: 'how+to+replace+bike+cassette' },
  { title: 'Replace disc rotors',      query: 'how+to+replace+disc+brake+rotors+bike' },
  { title: 'Replace brake pads',       query: 'how+to+replace+disc+brake+pads+bike' },
  { title: 'Bleed hydraulic brakes',   query: 'how+to+bleed+hydraulic+brakes+bike' },
  { title: 'Wrap bar tape',            query: 'how+to+wrap+handlebar+tape+road+bike' },
  { title: 'Adjust derailleur',        query: 'how+to+adjust+rear+derailleur+bike' },
  { title: 'Clean & lube drivetrain',  query: 'how+to+clean+lube+bike+drivetrain' },
]

export default function DIYMaintenance() {
  return (
    <div className="card p-5 flex-1 min-w-0">
      <p className="section-title mb-0.5">Do it yourself</p>
      <p className="text-xs mb-4" style={{ color: 'var(--color-text-muted)' }}>Step-by-step video guides for key maintenance tasks</p>
      <div className="space-y-1.5">
        {DIY_TASKS.map(task => (
          <a
            key={task.title}
            href={`https://www.youtube.com/results?search_query=${task.query}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group"
            style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgb(var(--rgb-ink) / 0.05)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgb(var(--rgb-ink) / 0.02)'}
          >
            <Wrench size={15} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
            <span className="text-sm font-medium flex-1" style={{ color: 'var(--color-text)' }}>{task.title}</span>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ color: 'var(--color-bad-text)', shrink: 0 }}>
              <path d="M9 6L4.5 3v6L9 6z" fill="currentColor"/>
              <rect x="1" y="1" width="10" height="10" rx="2.5" stroke="currentColor" strokeWidth="1.2"/>
            </svg>
          </a>
        ))}
      </div>
    </div>
  )
}
