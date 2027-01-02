// One labelled form field (CIQ-334): the label sits a line above its input with room between them,
// and says when the field is required or optional. children: the input, select or textarea.
export default function Field({ label, need = null, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[13px] mb-1.5" style={{ color: 'var(--color-text-muted)' }}>
        {label}{need && <span className="text-[12px]"> ({need})</span>}
      </span>
      {children}
    </label>
  )
}
