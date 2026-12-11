'use strict'

// OAuth tokens encrypted at rest (CIQ-29): AES-256-GCM with TOKEN_ENCRYPTION_KEY (64 hex
// characters: `openssl rand -hex 32`), the same key on the local server, Vercel and the nightly
// job. A stored value is "enc:v1:<iv>:<tag>:<ciphertext>" (base64url); anything else is a
// token saved before encryption, read as is. Without a key nothing is encrypted, so turning it
// on is: set the key everywhere, and rows are encrypted as they're next read.
// Never log a key, a token or a ciphertext.

const crypto = require('crypto')

const PREFIX = 'enc:v1:'

// The key from the environment: a 32-byte Buffer, null when unset, or an error for a bad one.
function tokenKey(env = process.env) {
  const hex = (env.TOKEN_ENCRYPTION_KEY || '').trim()
  if (!hex) return null
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('TOKEN_ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32)')
  return Buffer.from(hex, 'hex')
}

const isEncrypted = value => typeof value === 'string' && value.startsWith(PREFIX)

function encryptToken(plain, key) {
  if (!key || plain == null) return plain
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  return PREFIX + [iv, cipher.getAuthTag(), data].map(b => b.toString('base64url')).join(':')
}

function decryptToken(stored, key) {
  if (!isEncrypted(stored)) return stored
  if (!key) throw new Error('These tokens are encrypted: set TOKEN_ENCRYPTION_KEY on this server (the same key everywhere)')
  const [iv, tag, data] = stored.slice(PREFIX.length).split(':').map(s => Buffer.from(s, 'base64url'))
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    throw new Error("Couldn't decrypt the saved tokens: TOKEN_ENCRYPTION_KEY differs from the one they were saved with")
  }
}

module.exports = { tokenKey, isEncrypted, encryptToken, decryptToken }
