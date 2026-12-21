export default function EmptyChart({ message = 'No data in this range' }) {
  return (
    <div className="h-40 flex items-center justify-center rounded-xl"
      style={{ backgroundColor: 'rgb(var(--rgb-ink) / 0.03)', border: '0.5px dashed rgb(var(--rgb-ink) / 0.15)' }}>
      <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>{message}</p>
    </div>
  )
}
