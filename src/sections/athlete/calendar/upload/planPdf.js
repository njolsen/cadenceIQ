import { PLAN_COLUMNS } from '../../../../lib/planFormat'
import { PlanFileError } from './planFiles'

// A plan table in a PDF (CIQ-87). PDF.js (loaded only when a PDF is picked) gives each page's
// words with their positions; pdfTextToRows() puts them back into rows and columns using the
// header row's positions. Works for tables a spreadsheet, Word or an AI chat exports; a
// scanned page has no text and is reported as such.

export async function readPdfRows(buffer) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfTextToRows(await pdfPages(pdfjs, buffer))
}

// A PDF's text, line by line (AI reading, CIQ-88), for plans that aren't a table.
export async function readPdfText(buffer) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfPagesText(await pdfPages(pdfjs, buffer))
}

export function pdfPagesText(pages) {
  if (!pages.some(p => p.length)) throw new PlanFileError('This PDF has no text in it (a scan or photo?), so it can\'t be read.')
  return pages.map(page => lines(page).map(l => l.items.map(i => i.str.trim()).join(' ')).join('\n')).join('\n\n').trim()
}

// Every page's text items as { str, x, y, w } (shared with the tests, which pass PDF.js's
// legacy build).
export async function pdfPages(pdfjs, buffer) {
  // PDF.js 6 frees a document through its loading task (the document's own destroy() is gone).
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false })
  let doc
  try { doc = await task.promise } catch {
    await task.destroy()
    throw new PlanFileError('The PDF could not be opened.')
  }
  try {
    const pages = []
    for (let n = 1; n <= doc.numPages; n++) {
      const content = await (await doc.getPage(n)).getTextContent()
      pages.push(content.items.filter(i => i.str?.trim()).map(i => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width })))
    }
    return pages
  } finally {
    await task.destroy()
  }
}

const LABELS = new Set(PLAN_COLUMNS.map(c => c.label))
const SAME_LINE = 2.5 // points

// Items → lines (top to bottom), each sorted left to right.
function lines(items) {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const out = []
  for (const it of sorted) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.y - it.y) <= SAME_LINE) last.items.push(it)
    else out.push({ y: it.y, items: [it] })
  }
  for (const l of out) l.items.sort((a, b) => a.x - b.x)
  return out
}

const isHeader = l => l.items.filter(i => LABELS.has(i.str.trim().toLowerCase())).length >= 4

export function pdfTextToRows(pages) {
  if (!pages.some(p => p.length)) throw new PlanFileError('This PDF has no text in it (a scan or photo?). Ask the AI chat for a .csv file instead.')
  let columns = null // [{ label, x }]
  const rows = []
  for (const page of pages) {
    for (const line of lines(page)) {
      if (isHeader(line)) {
        if (!columns) {
          columns = line.items.map(i => ({ label: i.str.trim().toLowerCase(), x: i.x }))
          rows.push(columns.map(c => c.label))
        }
        continue // a header repeated on a later page
      }
      if (!columns) continue // text above the table
      const cells = columns.map(() => [])
      for (const it of line.items) {
        let col = 0
        while (col + 1 < columns.length && columns[col + 1].x <= it.x + SAME_LINE) col++
        cells[col].push(it.str.trim())
      }
      const row = cells.map(c => c.join(' ').replace(/\s+/g, ' ').trim())
      const at = label => row[columns.findIndex(c => c.label === label)] ?? ''
      // A wrapped cell's next line: nothing in the columns every row has.
      if (rows.length > 1 && !['type', 'week', 'day', 'date'].some(at)) {
        const prev = rows[rows.length - 1]
        row.forEach((v, i) => { if (v) prev[i] = prev[i] ? `${prev[i]} ${v}` : v })
      } else rows.push(row)
    }
  }
  if (!columns) throw new PlanFileError('No plan table found in the PDF.')
  return rows
}
