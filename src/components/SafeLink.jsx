import { ExternalLink } from 'lucide-react'
import { safeLink } from '../lib/links'

// A rider's link as 'View at shop.example' (CIQ-275 / CIQ-276): only a plain https link is
// drawn, in a new tab with no referrer; anything else draws nothing.
// short shows only the host.
export default function SafeLink({ url, className = 'btn-ghost text-xs inline-flex', testId, short = false }) {
  const link = safeLink(url)
  if (!link) return null
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer nofollow ugc" referrerPolicy="no-referrer"
      className={`${className} items-center gap-1`} data-testid={testId}
      aria-label={`View at ${link.host} (opens a new tab)`} style={short ? { color: 'var(--color-blue-text)' } : undefined}>
      {short ? link.host : `View at ${link.host}`} <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
    </a>
  )
}
