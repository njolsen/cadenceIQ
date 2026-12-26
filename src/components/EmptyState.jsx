// One empty state for a screen with nothing to show yet (CIQ-301): a drawing, a title, one
// muted sentence and the next step as a button (primary for the one step that matters, ghost
// for an optional one). The panel is centred in a min-height close to the loaded layout, so an
// empty tab doesn't collapse to a blank page.
export default function EmptyState({ drawing, title, children, actions, testId, minHeight = 320 }) {
  return (
    <div className="card px-5 py-8 sm:px-8 flex flex-col items-center justify-center text-center gap-3"
      style={{ minHeight }} data-testid={testId}>
      {drawing}
      <h2 className="text-base font-semibold mt-1" style={{ color: 'var(--color-text)' }}>{title}</h2>
      {children && <p className="text-sm max-w-md" style={{ color: 'var(--color-text-muted)' }}>{children}</p>}
      {actions && <div className="flex flex-wrap justify-center gap-2.5 mt-1">{actions}</div>}
    </div>
  )
}
