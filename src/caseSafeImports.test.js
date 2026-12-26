import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'

// Macs ignore capital letters in file names, so with both GettingStarted.jsx and gettingStarted.js
// in a folder, `import './GettingStarted'` can load the wrong one there (the iPhone app is built on
// a Mac, CIQ-204). An import that two files could answer must name its extension.
const EXT = ['.js', '.jsx', '.mjs', '.ts', '.tsx', '.json']
const IMPORT = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g

function sources(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name)
    if (entry.isDirectory()) sources(p, out)
    else if (/\.(js|jsx)$/.test(entry.name)) out.push(p)
  }
  return out
}

describe('imports that a Mac could confuse', () => {
  it('name their extension when two files differ only by capital letters', () => {
    const bad = []
    for (const file of sources('src')) {
      for (const [, spec] of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) {
        if (EXT.includes(path.extname(spec))) continue
        const target = path.join(path.dirname(file), spec)
        const dir = path.dirname(target)
        if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue
        const base = path.basename(target).toLowerCase()
        const matches = fs.readdirSync(dir).filter(n => EXT.includes(path.extname(n)) && path.basename(n, path.extname(n)).toLowerCase() === base)
        if (matches.length > 1) bad.push(`${file}: '${spec}' could be ${matches.join(' or ')}`)
      }
    }
    expect(bad).toEqual([])
  })
})
