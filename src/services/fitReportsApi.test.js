import { describe, it, expect } from 'vitest'
import { reportFileError, reportName, MAX_REPORT_BYTES } from './fitReportsApi'

describe('fit report files (CIQ-64)', () => {
  it('accepts a PDF up to 10 MB', () => {
    expect(reportFileError({ name: 'fit.pdf', type: 'application/pdf', size: 2000 })).toBeNull()
    expect(reportFileError({ name: 'FIT.PDF', type: '', size: 2000 })).toBeNull()
  })

  it('refuses other files, empty ones and big ones', () => {
    expect(reportFileError(null)).toBe('Choose a PDF file.')
    expect(reportFileError({ name: 'fit.docx', type: 'application/msword', size: 10 })).toBe('Fit reports must be PDF files.')
    expect(reportFileError({ name: 'fit.pdf', type: 'application/pdf', size: MAX_REPORT_BYTES + 1 })).toBe('That PDF is over 10 MB.')
    expect(reportFileError({ name: 'fit.pdf', type: 'application/pdf', size: 0 })).toBe('That file is empty.')
  })

  it('keeps just the file name, at most 200 characters', () => {
    expect(reportName('C:\\fits\\Retul 2026.pdf')).toBe('Retul 2026.pdf')
    expect(reportName('')).toBe('Fit report.pdf')
    expect(reportName('a'.repeat(300) + '.pdf')).toHaveLength(200)
  })
})
