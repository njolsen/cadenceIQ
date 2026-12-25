// A labelled input on the sign-in and password screens, and in Settings → Password.
export default function AuthField({ label, value, onChange, ...input }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input
        value={value} onChange={e => onChange(e.target.value)} {...input}
        className="mt-1 w-full rounded-xl px-3 py-2.5 text-sm outline-none"
        style={{ border: 'var(--border)', backgroundColor: 'rgb(var(--rgb-ink) / 0.03)' }}
      />
    </label>
  )
}
