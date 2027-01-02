// The buttons row every post form ends with (CIQ-334): the main action and Cancel, 44 px tall on a phone.
export default function FormButtons({ busy, label, onCancel }) {
  return (
    <div className="flex gap-2 pt-1">
      <button type="submit" className="btn-primary text-[13px] px-5 min-h-[44px] sm:min-h-[36px]" disabled={busy}>{busy ? 'Saving…' : label}</button>
      <button type="button" className="btn-ghost text-[13px] px-5 min-h-[44px] sm:min-h-[36px]" onClick={onCancel} disabled={busy}>Cancel</button>
    </div>
  )
}
