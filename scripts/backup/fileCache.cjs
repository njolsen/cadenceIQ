'use strict'

// Backups copy only new files (CIQ-263). Storage files (ride recordings above all) never change
// once written, so downloading every one each week would soon pass Supabase's download allowance.
//
// Each file is encrypted on its own with age to the owner's key the first time it is downloaded,
// and that ciphertext is kept in a cache next to the backups (<BACKUP_DIR>/.file-cache: blobs
// named by a hash of bucket + path, and index.json). A later backup reuses a cached file when
// Storage still lists it with the same tag (eTag, size, last update); anything new or changed is
// downloaded again. Every backup still carries every file (as files/<bucket>/<path>.age inside
// the encrypted archive), so each one restores on its own. Plain file contents never touch the
// disk: they go from the download straight into age. Files gone from Storage leave the cache on
// the same run, so a deleted ride is out of the cache at once and out of every backup within
// BACKUP.KEEP_DAYS. A new age recipient empties the cache.

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { spawnSync } = require('child_process')

const INDEX = 'index.json'

const blobName = (bucket, p) => `${crypto.createHash('sha256').update(`${bucket}\0${p}`).digest('hex')}.age`

function emptyIndex(recipient) { return { version: 1, recipient, files: {} } }

// The saved index, or an empty one when there is none, it can't be read, or it was made for
// another key.
function readIndex(dir, recipient) {
  try {
    const idx = JSON.parse(fs.readFileSync(path.join(dir, INDEX), 'utf8'))
    if (idx?.version === 1 && idx.recipient === recipient && idx.files && typeof idx.files === 'object') return idx
  } catch { /* no index yet */ }
  return emptyIndex(recipient)
}

// What to do with each listed file: reuse its cached copy, or fetch it again.
// entries: [{ bucket, path, tag }]; has(blob): is that blob in the cache. Pure.
function planFiles(entries, index, has = () => true) {
  const reuse = []
  const fetch = []
  for (const e of entries) {
    const key = `${e.bucket}/${e.path}`
    const was = index.files[key]
    const blob = blobName(e.bucket, e.path)
    if (e.tag && was && was.tag === e.tag && was.blob === blob && has(blob)) reuse.push({ ...e, blob })
    else fetch.push({ ...e, blob })
  }
  return { reuse, fetch }
}

// Blobs in the cache folder that no listed file uses: deleted or renamed in Storage, or left by
// an interrupted run. Pure.
function staleBlobs(names, keep) {
  const wanted = new Set(keep)
  return names.filter(n => /^[0-9a-f]{64}\.age(\.partial)?$/.test(n) && !wanted.has(n))
}

// Encrypt bytes to the recipient straight from memory into out (via a .partial file).
function encryptBytes(bytes, recipient, out) {
  const r = spawnSync('age', ['-r', recipient, '-o', `${out}.partial`], { input: bytes, maxBuffer: 1024 })
  if (r.status !== 0) {
    fs.rmSync(`${out}.partial`, { force: true })
    throw new Error(`age couldn’t encrypt a file: ${String(r.stderr || '').trim().split('\n').at(-1)}`)
  }
  fs.chmodSync(`${out}.partial`, 0o600)
  fs.renameSync(`${out}.partial`, out)
}

// Decrypt one file for the restore, into memory.
function decryptFile(file, keyFile) {
  const r = spawnSync('age', ['-d', '-i', keyFile, file], { maxBuffer: 1024 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`age couldn’t decrypt a file: ${String(r.stderr || '').trim().split('\n').at(-1)}`)
  return r.stdout
}

module.exports = { INDEX, blobName, emptyIndex, readIndex, planFiles, staleBlobs, encryptBytes, decryptFile }
