import { useEffect, useRef, useState } from 'react'

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let loading = null

// Cloudflare's script, loaded once and only when a sign-up form is shown.
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = () => resolve(window.turnstile)
    s.onerror = () => { loading = null; reject(new Error('captcha')) }
    document.head.appendChild(s)
  })
  return loading
}

// The "not a robot" check before sign-up (CIQ-95): Cloudflare Turnstile, usually no puzzle.
// onToken(token | null): a token to send with the sign-up, or null when it expires or fails.
// resetKey: change it to get a fresh token (each one can be used once).
export default function Captcha({ siteKey, onToken, resetKey }) {
  const box = useRef(null)
  const [failed, setFailed] = useState(false)
  const tokenRef = useRef(onToken)
  useEffect(() => { tokenRef.current = onToken })

  useEffect(() => {
    let id = null
    let gone = false
    loadTurnstile().then(ts => {
      if (gone || !box.current) return
      id = ts.render(box.current, {
        sitekey: siteKey,
        theme: 'dark',
        callback: t => tokenRef.current(t),
        'expired-callback': () => tokenRef.current(null),
        'error-callback': () => { tokenRef.current(null); setFailed(true) },
      })
    }).catch(() => setFailed(true))
    return () => { gone = true; if (id !== null) window.turnstile?.remove(id) }
  }, [siteKey, resetKey])

  return (
    <div className="mt-3">
      <div ref={box} />
      {failed && <p className="text-[15px] mt-1" style={{ color: 'var(--color-bad)' }}>The robot check didn&apos;t load. Reload the page to try again.</p>}
    </div>
  )
}
