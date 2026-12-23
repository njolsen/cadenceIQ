import { Wrench, PlayCircle } from 'lucide-react'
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
    <div className="card p-5 min-w-0">
      <p className="section-title mb-0.5">Do it yourself</p>
      <p className="text-xs mb-3" style={{ color: 'var(--color-text-muted)' }}>Video guides on YouTube for the usual jobs.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {DIY_TASKS.map(task => (
          <a
            key={task.title}
            href={`https://www.youtube.com/results?search_query=${task.query}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors"
            style={{ border: '0.5px solid rgb(var(--rgb-ink) / 0.08)', backgroundColor: 'rgb(var(--rgb-ink) / 0.02)' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgb(var(--rgb-ink) / 0.05)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgb(var(--rgb-ink) / 0.02)'}
          >
            <Wrench size={14} className="shrink-0" style={{ color: 'var(--color-icon)' }} />
            <span className="text-xs font-medium flex-1 min-w-0" style={{ color: 'var(--color-text)' }}>{task.title}</span>
            <PlayCircle size={13} className="shrink-0" aria-hidden="true" style={{ color: 'var(--color-text-muted)' }} />
          </a>
        ))}
      </div>
    </div>
  )
}
