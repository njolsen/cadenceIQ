import { describe, it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const { tokenKey, isEncrypted, encryptToken, decryptToken } = require('./tokenCrypto.cjs')
const { dbStore, freshAccessToken } = require('./tokenStore.cjs')

const KEY = Buffer.alloc(32, 7)
const OTHER = Buffer.alloc(32, 9)

// A fake integration_tokens table: select / update (with eq filters) / upsert / delete.
function fakeDb(rows) {
  const from = () => {
    let op = 'select', patch = null
    const filters = []
    const match = r => filters.every(([c, v]) => r[c] === v)
    const result = () => {
      const hit = rows.filter(match)
      if (op === 'update') hit.forEach(r => Object.assign(r, patch))
      if (op === 'delete') hit.forEach(r => rows.splice(rows.indexOf(r), 1))
      return { data: hit.map(r => ({ ...r })), error: null }
    }
    const b = {
      select: () => b,
      update: p => { op = 'update'; patch = p; return b },
      delete: () => { op = 'delete'; return b },
      upsert: async row => {
        const i = rows.findIndex(r => r.user_id === row.user_id && r.provider === row.provider)
        if (i >= 0) rows[i] = { ...rows[i], ...row }; else rows.push(row)
        return { error: null }
      },
      eq: (c, v) => { filters.push([c, v]); return b },
      limit: async () => result(),
      then: (ok, bad) => Promise.resolve(result()).then(ok, bad),
    }
    return b
  }
  return { from }
}
const row = extra => ({ user_id: 'u1', provider: 'whoop', access_token: 'acc-1', refresh_token: 'ref-1', expires_at: '2020-01-01T00:00:00Z', profile: null, connected_at: '2026-01-01T00:00:00Z', ...extra })

describe('tokenCrypto', () => {
  it('round-trips, with a fresh IV each time', () => {
    const a = encryptToken('secret-token', KEY)
    expect(isEncrypted(a)).toBe(true)
    expect(a).not.toContain('secret-token')
    expect(encryptToken('secret-token', KEY)).not.toBe(a)
    expect(decryptToken(a, KEY)).toBe('secret-token')
  })

  it('leaves tokens alone without a key, reads old plain tokens, refuses a wrong or missing key', () => {
    expect(encryptToken('plain', null)).toBe('plain')
    expect(decryptToken('plain', KEY)).toBe('plain')
    const a = encryptToken('t', KEY)
    expect(() => decryptToken(a, OTHER)).toThrow(/differs/)
    expect(() => decryptToken(a, null)).toThrow(/set TOKEN_ENCRYPTION_KEY/)
  })

  it('reads the key from the environment', () => {
    expect(tokenKey({})).toBe(null)
    expect(tokenKey({ TOKEN_ENCRYPTION_KEY: 'ab'.repeat(32) })).toEqual(Buffer.alloc(32, 0xab))
    expect(() => tokenKey({ TOKEN_ENCRYPTION_KEY: 'short' })).toThrow(/64 hex/)
  })
})

describe('dbStore with encryption (CIQ-29)', () => {
  it('reads a row saved before encryption and encrypts it in place', async () => {
    const rows = [row()]
    const s = await dbStore(fakeDb(rows), 'whoop', 'u1', { key: KEY }).load()
    expect(s).toMatchObject({ accessToken: 'acc-1', refreshToken: 'ref-1' })
    expect(isEncrypted(rows[0].access_token) && isEncrypted(rows[0].refresh_token)).toBe(true)
    expect(decryptToken(rows[0].refresh_token, KEY)).toBe('ref-1')
  })

  it('refreshes through the encrypted row (compare-and-swap on the stored value)', async () => {
    const rows = [row()]
    const store = dbStore(fakeDb(rows), 'whoop', 'u1', { key: KEY })
    const session = await store.load()
    const next = await freshAccessToken(store, session, async () => ({ accessToken: 'acc-2', refreshToken: 'ref-2', expiresAt: Date.now() + 3600e3 }))
    expect(next.accessToken).toBe('acc-2')
    expect(decryptToken(rows[0].refresh_token, KEY)).toBe('ref-2')
    expect(JSON.stringify(rows)).not.toMatch(/acc-2|ref-2/)
    expect((await dbStore(fakeDb(rows), 'whoop', 'u1', { key: KEY }).load()).refreshToken).toBe('ref-2')
  })

  it('loses the race cleanly when another holder refreshed first', async () => {
    const rows = [row({ access_token: encryptToken('acc-1', KEY), refresh_token: encryptToken('ref-1', KEY) })]
    const mine = dbStore(fakeDb(rows), 'whoop', 'u1', { key: KEY })
    await mine.load()
    await dbStore(fakeDb(rows), 'whoop', 'u1', { key: KEY }).save({ accessToken: 'theirs', refreshToken: 'ref-theirs', expiresAt: Date.now() + 3600e3 })
    expect(await mine.save({ accessToken: 'mine', refreshToken: 'ref-mine', expiresAt: Date.now() }, { previousRefreshToken: 'ref-1' })).toBe(false)
    expect(decryptToken(rows[0].access_token, KEY)).toBe('theirs')
  })

  it('changes nothing without a key', async () => {
    const rows = [row()]
    const store = dbStore(fakeDb(rows), 'whoop', 'u1', { key: null })
    await store.load()
    expect(await store.save({ accessToken: 'acc-2', refreshToken: 'ref-2', expiresAt: Date.now() }, { previousRefreshToken: 'ref-1' })).toBe(true)
    expect(rows[0]).toMatchObject({ access_token: 'acc-2', refresh_token: 'ref-2' })
  })
})
