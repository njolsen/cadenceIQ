import { describe, expect, it } from 'vitest'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const app = require('./server.cjs')

// The iPhone app (CIQ-204) calls the API from capacitor://localhost; nothing else new is allowed.
async function preflight(origin) {
  const server = app.listen(0)
  try {
    const { port } = server.address()
    const res = await fetch(`http://127.0.0.1:${port}/api/zwift/status`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    })
    return res.headers.get('access-control-allow-origin')
  } finally { server.close() }
}

describe('CORS (CIQ-204)', () => {
  it('allows the iPhone app and the site, not other origins', async () => {
    expect(await preflight('capacitor://localhost')).toBe('capacitor://localhost')
    expect(await preflight('https://evil.example')).toBeNull()
  })
})
