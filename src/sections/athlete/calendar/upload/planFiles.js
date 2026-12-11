import { strFromU8, unzipSync } from 'fflate'

// Plan files → table rows (CIQ-87): arrays of cell strings, header row included, read in the
// browser so the file never leaves it. CSV / TSV, .xlsx, .docx (the first table with a plan
// header) and PDF (planPdf.js, loaded only when needed). No AI: a file that isn't a table
// in the CadenceIQ format is reported as such by planRead.

export const PLAN_FILE_ACCEPT = '.csv,.tsv,.txt,.xlsx,.docx,.pdf'

export class PlanFileError extends Error {}

const ext = name => (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase()

// → rows (string[][]). Throws PlanFileError with a message for the rider.
export async function readPlanFile(name, buffer) {
  const type = ext(name)
  if (['csv', 'tsv', 'txt'].includes(type)) return parseDelimited(new TextDecoder().decode(buffer))
  if (type === 'xlsx') return readXlsx(buffer)
  if (type === 'docx') return readDocx(buffer)
  if (type === 'pdf') {
    const { readPdfRows } = await import('./planPdf')
    return readPdfRows(buffer)
  }
  if (type === 'doc' || type === 'xls') throw new PlanFileError(`Old .${type} files can't be read: save it as .${type}x or .csv first.`)
  throw new PlanFileError('Choose a .csv, .xlsx, .docx or .pdf file.')
}

// CSV, or semicolon / tab separated (spreadsheets in some countries). The separator is taken
// from the first line, which holds no structure text.
export function parseDelimited(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const first = text.split('\n').find(l => l.trim()) ?? ''
  const count = ch => first.split(ch).length - 1
  const sep = count('\t') > count(',') ? '\t' : count(';') > count(',') ? ';' : ','
  const rows = []; let row = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === sep) { row.push(field); field = '' }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else field += ch
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter(r => r.some(c => c.trim()))
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
  return ENTITIES[e] ?? m
})
// The text of every <t> (or <w:t>) inside a piece of XML.
const texts = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`, 'g'))].map(m => decode(m[1])).join('')

function unzip(buffer) {
  try { return unzipSync(new Uint8Array(buffer)) } catch { throw new PlanFileError('The file looks damaged: it could not be opened.') }
}

// Column letters of a cell reference → 0-based index (B3 → 1).
const colIndex = ref => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1

// The first sheet of a workbook. Numbers come back as Excel stores them (planRead turns time
// fractions and date serials into h:mm and dates).
export function readXlsx(buffer) {
  const files = unzip(buffer)
  const file = path => (files[path] ? strFromU8(files[path]) : null)
  const workbook = file('xl/workbook.xml'), rels = file('xl/_rels/workbook.xml.rels')
  let sheetPath = 'xl/worksheets/sheet1.xml'
  const firstId = workbook?.match(/<sheet\s[^>]*r:id="([^"]+)"/)?.[1]
  const rel = firstId && rels ? [...rels.matchAll(/<Relationship\s[^>]*>/g)].map(m => m[0]).find(r => r.includes(`Id="${firstId}"`)) : null
  const target = rel?.match(/Target="([^"]+)"/)?.[1]
  if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  const sheet = file(sheetPath)
  if (!sheet) throw new PlanFileError('The spreadsheet has no sheet to read.')
  const shared = [...(file('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1], 't'))
  const rows = []
  for (const [, body] of sheet.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = []
    for (const [, attrs, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1]
      const t = attrs.match(/t="(\w+)"/)?.[1]
      const v = inner.match(/<v>([^<]*)<\/v>/)?.[1]
      const value = t === 's' ? shared[Number(v)] ?? '' : t === 'inlineStr' ? texts(inner, 't') : decode(v ?? '')
      row[ref ? colIndex(ref) : row.length] = value
    }
    rows.push(Array.from(row, c => c ?? ''))
  }
  return rows.filter(r => r.some(c => c.trim()))
}

// Every table in a Word document, as rows; the first one that holds a plan header is used by
// planRead (readDocx returns the tables one after another, so it finds it).
export function readDocx(buffer) {
  const doc = unzip(buffer)['word/document.xml']
  if (!doc) throw new PlanFileError('The Word file has no document in it.')
  const xml = strFromU8(doc)
  const rows = []
  for (const [, table] of xml.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)) {
    for (const [, tr] of table.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
      rows.push([...tr.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(([, tc]) =>
        [...tc.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map(([, p]) => texts(p, 'w:t')).filter(Boolean).join(' ')))
    }
  }
  if (!rows.length) throw new PlanFileError('No table found in the Word file. The plan has to be a table with the columns from the guide.')
  return rows.filter(r => r.some(c => c.trim()))
}

// A plan file as plain text, for AI reading (CIQ-88) when it isn't in the CadenceIQ format:
// spreadsheet rows and Word table rows as tab-separated lines, Word paragraphs and PDF lines as
// they are. Read in the browser; only this text is sent, and only once the rider asks.
export async function planText(name, buffer) {
  const type = ext(name)
  if (['csv', 'tsv', 'txt'].includes(type)) return new TextDecoder().decode(buffer).replace(/^\uFEFF/, '').trim()
  if (type === 'xlsx') return readXlsx(buffer).map(r => r.join('\t').trimEnd()).join('\n')
  if (type === 'docx') return docxText(buffer)
  if (type === 'pdf') {
    const { readPdfText } = await import('./planPdf')
    return readPdfText(buffer)
  }
  return readPlanFile(name, buffer) // throws the same message for a type we can't open
}

// Every paragraph and table of a Word document, in order.
export function docxText(buffer) {
  const doc = unzip(buffer)['word/document.xml']
  if (!doc) throw new PlanFileError('The Word file has no document in it.')
  const para = p => texts(p, 'w:t')
  const out = []
  for (const [block] of strFromU8(doc).matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)) {
    if (block.startsWith('<w:tbl>')) {
      for (const [, tr] of block.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
        out.push([...tr.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(([, tc]) =>
          [...tc.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map(([, p]) => para(p)).filter(Boolean).join(' ')).join('\t'))
      }
    } else out.push(para(block))
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}
