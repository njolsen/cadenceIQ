// Rows of objects → CSV text (RFC 4180): one column per key seen in any row, in first-seen
// order; objects and arrays (jsonb columns) written as JSON; empty for null / missing.
export function toCsv(rows) {
  const columns = [...new Set(rows.flatMap(r => Object.keys(r)))]
  const cell = v => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [columns.map(cell).join(','), ...rows.map(r => columns.map(c => cell(r[c])).join(','))].join('\r\n') + '\r\n'
}
