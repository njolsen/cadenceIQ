// What the .fit upload says after many files (CIQ-128): one line of counts, and a line per file.
// results: [{ status: 'added' | 'duplicate' | 'failed', text }].

export function uploadSummary(results) {
  const count = status => results.filter(r => r.status === status).length
  const added = count('added'), dupes = count('duplicate'), failed = count('failed')
  const parts = []
  if (added) parts.push(`Added ${added} ride${added === 1 ? '' : 's'}`)
  if (dupes) parts.push(`${dupes} already uploaded`)
  if (failed) parts.push(`${failed} failed`)
  return { text: parts.join(' · ') || 'Nothing uploaded', ok: failed === 0, added, failed }
}

// Only .fit files are sent; anything else is reported, not uploaded.
export const isFitFile = file => /\.fit$/i.test(file?.name ?? '')

export const progressText = (done, total) => (total > 1 ? `Uploading ${done + 1} of ${total}…` : 'Uploading…')
