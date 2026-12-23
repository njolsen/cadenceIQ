import { useId } from 'react'

// One section of My Garage (CIQ-259): the same short header everywhere (a title, an optional
// count and hint, an action on the right), so the page reads top to bottom in one rhythm.
export default function GarageSection({ title, count, hint, action, children, testId }) {
  const id = useId()
  return (
    <section aria-labelledby={id} data-testid={testId}>
      <div className="flex items-end justify-between gap-3 mb-2.5">
        <div className="min-w-0">
          <h2 id={id} className="text-[15px] font-semibold flex items-center gap-2" style={{ color: 'var(--color-text)' }}>
            {title}
            {count != null && (
              <span className="data-value text-[11px] font-medium px-1.5 py-0.5 rounded-full"
                style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.07)', color: 'var(--color-text-muted)' }}>{count}</span>
            )}
          </h2>
          {hint && <p className="text-xs mt-0.5" style={{ color: 'var(--color-text-muted)' }}>{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  )
}

// The small "+ Add …" button the section headers share.
export function AddButton({ children, onClick }) {
  return (
    <button onClick={onClick} className="text-[11px] font-semibold px-3 py-1.5 rounded-lg transition-colors"
      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.06)', color: 'var(--color-text)' }}>{children}</button>
  )
}
