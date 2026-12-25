import { Bike, CalendarDays, HeartPulse } from 'lucide-react'

// The first-run Overview (CIQ-283): with no rides, no plan and no wearable, one panel with the
// few things to do first, instead of an empty card for each. Each row's button is the same step
// the cards ask for once there is something to show; the check-in stays in the Today section.
// onConnect(), onBuildPlan(), onUploadPlan(), onCheckIn(): the steps' actions.
export default function FirstRun({ onConnect, onBuildPlan, onUploadPlan, onCheckIn }) {
  const steps = [
    { key: 'ride', Icon: Bike, title: 'Connect where you ride', line: 'Garmin or Zwift, or upload ride files. Your fitness and week build from them.',
      actions: [{ label: 'Connect where you ride', onClick: onConnect }] },
    { key: 'plan', Icon: CalendarDays, title: 'Plan your weeks', line: 'Build a plan here or upload one you already have.',
      actions: [{ label: 'Build my plan', onClick: onBuildPlan }, { label: 'Upload my plan', onClick: onUploadPlan }] },
    { key: 'body', Icon: HeartPulse, title: 'Tell us how you feel', line: 'A quick check-in each morning, or connect a wearable for recovery.',
      actions: [{ label: 'Tell us how you feel', onClick: onCheckIn }, { label: 'Connect a wearable', onClick: onConnect }] },
  ]
  return (
    <section aria-labelledby="first-run-title" data-testid="first-run" className="card px-5 py-4">
      <h3 id="first-run-title" className="text-[18px] font-bold">Set up your week</h3>
      <p className="text-[13px] mt-0.5" style={{ color: 'var(--color-text-muted)' }}>Three things fill this page with your own numbers. Do any of them first.</p>
      <ol className="mt-2">
        {steps.map(({ key, Icon, title, line, actions }) => (
          <li key={key} data-testid={`first-run-${key}`} className="flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2 py-3 border-t" style={{ borderColor: 'var(--color-line)' }}>
            <Icon size={20} strokeWidth={1.75} className="hidden sm:block shrink-0" style={{ color: 'var(--color-icon)' }} aria-hidden="true" />
            <div className="min-w-0 sm:flex-1">
              <p className="text-[15px] font-semibold">{title}</p>
              <p className="text-[13px]" style={{ color: 'var(--color-text-muted)' }}>{line}</p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 shrink-0">
              {actions.map(a => <button key={a.label} onClick={a.onClick} className="min-h-[36px] text-[14px] font-semibold" style={{ color: 'var(--color-blue-text)' }}>{a.label}</button>)}
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
