import FitUpload from './FitUpload'

// A calendar with no plan, no rides and no races (CIQ-293): one short line and its first steps
// instead of weeks of blank cells. The plan steps (Build / Upload my plan) are in the header above,
// so they aren't repeated here. onAdd opens the Add menu for today.
export default function CalendarEmpty({ onAdd, ftp, onUploaded }) {
  return (
    <div className="px-5 py-5 flex flex-col gap-3" data-testid="calendar-empty">
      <div>
        <p className="font-semibold text-sm">Nothing on your calendar yet</p>
        <p className="text-[13px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>
          Build or upload a plan above, add your first session, or bring in rides you've already done:
          upload .fit files from any bike computer or app, as many as you like.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={onAdd} className="btn-ghost border-thin text-[13px] px-3 py-1.5 font-semibold" style={{ color: 'var(--color-blue-text)' }}>Add your first session</button>
        <FitUpload ftp={ftp} onUploaded={onUploaded} />
      </div>
    </div>
  )
}
