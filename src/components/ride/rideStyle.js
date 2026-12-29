// The ride view's look on navy, shared by its views, bars and controls.
export const dim = { color: 'rgb(var(--rgb-white) / 0.62)' }
export const shade = { backgroundColor: 'rgb(var(--rgb-white) / 0.06)' }
export const ctl = 'flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium disabled:opacity-40'
export const ctlStyle = { ...shade, color: 'var(--color-white)', border: '1px solid rgb(var(--rgb-white) / 0.14)' }
export const pctText = v => (v == null ? null : Math.round(v * 100))
