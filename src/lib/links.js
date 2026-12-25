// Links riders paste (deals CIQ-275, wishlist parts CIQ-276): plain https only, never fetched by
// CadenceIQ, opened in a new tab with no referrer. The database checks the same shape.
export const LINK_MAX = 500
// Links open with rel="noopener noreferrer nofollow ugc" and no referrer (components/SafeLink.jsx).

// A link a rider may open: https only, no user name or password in it, a real host.
//   → { href, host } | null
export function safeLink(text) {
  const raw = String(text ?? '').trim()
  if (!raw || raw.length > LINK_MAX || /\s/.test(raw)) return null
  let url
  try { url = new URL(raw) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  const host = url.hostname.toLowerCase()
  if (!host.includes('.') || host.endsWith('.') || /^[\d.]+$/.test(host) || host.startsWith('[')) return null
  if (!raw.toLowerCase().startsWith(`https://${host}`)) return null
  return { href: url.href, host: host.replace(/^www\./, '') }
}
