import { useId } from 'react'
import CardHeader from '../../components/CardHeader'

// One section of My Garage (CIQ-259): the same short header everywhere (a title, an optional
// count and hint, an action on the right), so the page reads top to bottom in one rhythm.
export default function GarageSection({ icon: Icon, title, count, hint, action, children, testId }) {
  const id = useId()
  return (
    <section aria-labelledby={id} data-testid={testId}>
      <CardHeader icon={Icon} title={title} count={count} hint={hint} action={action} id={id} className="mb-2.5" />
      {children}
    </section>
  )
}

// The small "+ Add …" button the section headers share (CIQ-268: the action colour).
export function AddButton({ children, onClick }) {
  return (
    <button onClick={onClick} className="text-[11px] font-semibold px-3.5 py-1.5 rounded-full transition-colors"
      style={{ backgroundColor: 'rgb(var(--rgb-blue) / 0.12)', color: 'var(--color-blue-text)' }}>{children}</button>
  )
}
