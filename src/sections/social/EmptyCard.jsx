// A Social tab with nothing to show yet: what goes here, and one next step.
export default function EmptyCard({ children, action, onAction }) {
  return (
    <div className="card px-5 py-6 flex flex-col items-start gap-3">
      <p className="text-sm" style={{ color: 'var(--color-text-muted)' }}>{children}</p>
      <button type="button" className="btn-primary text-xs" onClick={onAction}>{action}</button>
    </div>
  )
}
