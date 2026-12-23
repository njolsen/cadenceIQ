import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createRequire } from 'module'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { spawnSync } from 'child_process'
import { Buffer } from 'buffer'

const require = createRequire(import.meta.url)
const { blobName, emptyIndex, readIndex, planFiles, staleBlobs, decryptFile } = require('./fileCache.cjs')
const { fileTag, listEntries } = require('./storageFiles.cjs')
const { backupFiles } = require('./backup.cjs')
const { restoreFiles } = require('./restore.cjs')

describe('a file’s tag', () => {
  it('is its eTag, size and last update; nothing to go on means never reused', () => {
    expect(fileTag({ updated_at: '2026-12-01T00:00:00Z', metadata: { eTag: '"abc"', size: 120 } })).toBe('"abc"|120|2026-12-01T00:00:00Z')
    expect(fileTag({ metadata: { size: 5 } })).toBeNull()
    expect(fileTag({})).toBeNull()
  })
  it('comes with each listed file', async () => {
    const api = { list: async () => ({ data: [{ name: 'a.gz', id: '1', updated_at: 't', metadata: { eTag: 'e', size: 3 } }], error: null }) }
    expect(await listEntries(api)).toEqual([{ path: 'a.gz', tag: 'e|3|t' }])
  })
})

describe('planFiles', () => {
  const e = (p, tag = 't1') => ({ bucket: 'ride-samples', path: p, tag })
  const idx = { version: 1, recipient: 'age1x', files: { 'ride-samples/u/1.gz': { tag: 't1', blob: blobName('ride-samples', 'u/1.gz') } } }
  it('reuses an unchanged cached file and fetches the rest', () => {
    const { reuse, fetch } = planFiles([e('u/1.gz'), e('u/2.gz')], idx)
    expect(reuse.map(x => x.path)).toEqual(['u/1.gz'])
    expect(fetch.map(x => x.path)).toEqual(['u/2.gz'])
  })
  it('fetches a changed file, one with no tag, and one whose blob is missing', () => {
    expect(planFiles([e('u/1.gz', 't2')], idx).fetch).toHaveLength(1)
    expect(planFiles([e('u/1.gz', null)], { ...idx, files: { 'ride-samples/u/1.gz': { tag: null, blob: blobName('ride-samples', 'u/1.gz') } } }).fetch).toHaveLength(1)
    expect(planFiles([e('u/1.gz')], idx, () => false).fetch).toHaveLength(1)
  })
  it('names blobs by bucket and path, never the path itself', () => {
    expect(blobName('a', 'b/c')).toMatch(/^[0-9a-f]{64}\.age$/)
    expect(blobName('a', 'b/c')).not.toBe(blobName('a/b', 'c'))
  })
  it('drops blobs no listed file uses, and only blobs', () => {
    const keep = blobName('b', 'x')
    const gone = blobName('b', 'y')
    expect(staleBlobs([keep, gone, `${gone}.partial`, 'index.json', 'notes.txt'], [keep])).toEqual([gone, `${gone}.partial`])
  })
})

describe('readIndex', () => {
  it('starts empty with no index, a bad one, or another key', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ciq-idx-'))
    expect(readIndex(dir, 'age1a')).toEqual(emptyIndex('age1a'))
    fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ version: 1, recipient: 'age1a', files: { k: { tag: 't', blob: 'b' } } }))
    expect(readIndex(dir, 'age1a').files.k.tag).toBe('t')
    expect(readIndex(dir, 'age1b').files).toEqual({})
    fs.writeFileSync(path.join(dir, 'index.json'), '{not json')
    expect(readIndex(dir, 'age1a').files).toEqual({})
    fs.rmSync(dir, { recursive: true })
  })
})

// End to end with the real age tool and a fake Storage (skipped where age isn't installed).
const hasAge = !spawnSync('age', ['--version']).error && !spawnSync('age-keygen', ['--version']).error

describe.skipIf(!hasAge)('backupFiles with the cache', () => {
  let root, keyFile, recipient, store, downloads
  const fakeDb = () => ({
    storage: {
      listBuckets: async () => ({ data: [{ id: 'ride-samples', public: false }], error: null }),
      from: () => ({
        list: async (prefix) => {
          const names = new Map()
          for (const [p, f] of Object.entries(store)) {
            if (prefix && !p.startsWith(`${prefix}/`)) continue
            const rest = prefix ? p.slice(prefix.length + 1) : p
            const [head, ...more] = rest.split('/')
            names.set(head, more.length ? { name: head, id: null } : { name: head, id: 'id', updated_at: f.at, metadata: { eTag: f.etag, size: f.body.length } })
          }
          return { data: [...names.values()], error: null }
        },
        download: async (p) => { downloads.push(p); return { data: new Blob([store[p].body]), error: null } },
      }),
    },
  })
  const run = async () => {
    const dir = fs.mkdtempSync(path.join(root, 'run-'))
    const counts = await backupFiles({ db: fakeDb(), recipient, dir, cacheDir: path.join(root, 'cache') })
    return { dir, counts }
  }
  const read = (dir, p) => decryptFile(path.join(dir, 'files', 'ride-samples', `${p}.age`), keyFile).toString()

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'ciq-cache-'))
    keyFile = path.join(root, 'key.txt')
    spawnSync('age-keygen', ['-o', keyFile])
    recipient = spawnSync('age-keygen', ['-y', keyFile], { encoding: 'utf8' }).stdout.trim()
    store = {
      'u1/1700000000000.json.gz': { body: 'secret ride one', etag: 'e1', at: 't1' },
      'u1/1700000100000.json.gz': { body: 'secret ride two', etag: 'e2', at: 't1' },
    }
    downloads = []
  })
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

  it('downloads each file once, and every backup still holds them all', async () => {
    const first = await run()
    expect(first.counts['ride-samples']).toMatchObject({ files: 2, downloaded: 2, reused: 0 })
    store['u2/1700000200000.json.gz'] = { body: 'secret ride three', etag: 'e3', at: 't2' }
    downloads = []
    const second = await run()
    expect(downloads).toEqual(['u2/1700000200000.json.gz'])
    expect(second.counts['ride-samples']).toMatchObject({ files: 3, downloaded: 1, reused: 2 })
    expect(read(second.dir, 'u1/1700000000000.json.gz')).toBe('secret ride one')
    expect(read(second.dir, 'u2/1700000200000.json.gz')).toBe('secret ride three')
    expect(read(first.dir, 'u1/1700000100000.json.gz')).toBe('secret ride two')
  })

  it('keeps only ciphertext: no plain contents or Storage paths in the cache', async () => {
    const { dir } = await run()
    const all = [path.join(root, 'cache'), dir].flatMap(d => fs.readdirSync(d, { recursive: true }).map(n => path.join(d, n)))
    for (const f of all.filter(f => fs.statSync(f).isFile())) expect(fs.readFileSync(f, 'latin1')).not.toContain('secret ride')
    for (const n of fs.readdirSync(path.join(root, 'cache'))) expect(n).toMatch(/^([0-9a-f]{64}\.age|index\.json)$/)
  })

  it('downloads a changed file again and drops a deleted one from the cache', async () => {
    await run()
    const cached = () => fs.readdirSync(path.join(root, 'cache')).filter(n => n.endsWith('.age')).length
    expect(cached()).toBe(2)
    store['u1/1700000000000.json.gz'] = { body: 'secret ride one, edited', etag: 'e1b', at: 't3' }
    delete store['u1/1700000100000.json.gz']
    downloads = []
    const { dir } = await run()
    expect(downloads).toEqual(['u1/1700000000000.json.gz'])
    expect(read(dir, 'u1/1700000000000.json.gz')).toBe('secret ride one, edited')
    expect(cached()).toBe(1)
  })

  it('restores the files decrypted, and an older backup of plain files as before', async () => {
    const { dir, counts } = await run()
    const uploaded = {}
    const scratch = {
      storage: {
        getBucket: async () => ({ data: null }),
        createBucket: async () => ({ error: null }),
        from: () => ({
          upload: async (key, body) => { uploaded[key] = Buffer.from(body).toString(); return { error: null } },
          list: async () => ({ data: Object.keys(uploaded).map(name => ({ name: name.replace(/\//g, '_'), id: 'id' })), error: null }),
        }),
      },
    }
    const out = await restoreFiles({ db: scratch, dir, manifest: { fileEncryption: 'age-per-file', files: counts }, keyFile })
    expect(out).toEqual([{ bucket: 'ride-samples', want: 2, there: 2, ok: true }])
    expect(uploaded).toEqual({ 'u1/1700000000000.json.gz': 'secret ride one', 'u1/1700000100000.json.gz': 'secret ride two' })

    const old = fs.mkdtempSync(path.join(root, 'old-'))
    fs.mkdirSync(path.join(old, 'files', 'ride-samples', 'u1'), { recursive: true })
    fs.writeFileSync(path.join(old, 'files', 'ride-samples', 'u1', 'a.json.gz'), 'plain')
    for (const k of Object.keys(uploaded)) delete uploaded[k]
    await restoreFiles({ db: scratch, dir: old, manifest: { files: { 'ride-samples': { files: 1 } } }, keyFile })
    expect(uploaded).toEqual({ 'u1/a.json.gz': 'plain' })
  })

  it('starts the cache again for a new key', async () => {
    await run()
    spawnSync('age-keygen', ['-o', `${keyFile}.new`])
    keyFile = `${keyFile}.new`
    recipient = spawnSync('age-keygen', ['-y', keyFile], { encoding: 'utf8' }).stdout.trim()
    downloads = []
    const { dir } = await run()
    expect(downloads).toHaveLength(2)
    expect(read(dir, 'u1/1700000000000.json.gz')).toBe('secret ride one')
  })
})
