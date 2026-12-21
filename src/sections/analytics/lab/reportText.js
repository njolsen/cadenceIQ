import { reportExt } from '../../../lib/labTests'

// A lab report's text, read in the browser (CIQ-220): PDF through PDF.js and Word (.docx) by
// unzipping it, with the same readers as Upload my plan. Nothing is sent anywhere. Throws a
// message the rider can act on: an old .doc, a scanned PDF with no text, a file that won't open.
export async function reportText(file) {
  const ext = reportExt(file)
  if (ext === 'doc') throw new Error('Old Word (.doc) files can’t be read here: save it as .docx or PDF, or type the numbers in.')
  const { planText } = await import('../../athlete/calendar/upload/planFiles')
  const text = await planText(`report.${ext}`, await file.arrayBuffer())
  if (!text.trim()) throw new Error('No text was found in this report, so nothing could be filled in.')
  return text
}
