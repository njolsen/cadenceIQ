import { useEffect, useEffectEvent, useState } from 'react'

// Load something whenever `key` changes (CIQ-145), without setting state inside the effect:
// the result remembers the key it was loaded for, so a new key reads as loading straight away.
//   key:  a string naming what to load (e.g. `${userId}|${ftp}`); null = don't load (idle).
//   load: () => Promise of the value; the latest one is used, so it needn't be memoised.
//   keep: show the last value while a new key loads (else value is undefined until it's in).
// → { status: 'idle' | 'loading' | 'ready' | 'error', value, error, reload, set }
//   reload(): load the same key again (status reads loading until it's back).
//   set(value | fn): change the loaded value in place (after a save).
export function useLoad(key, load, { keep = false } = {}) {
  const [run, setRun] = useState(0)
  const [state, setState] = useState({ for: null })
  const id = key == null ? null : `${key}#${run}`
  const fetchValue = useEffectEvent(load)

  useEffect(() => {
    if (id == null) return
    let live = true
    fetchValue().then(
      value => { if (live) setState({ for: id, status: 'ready', value, error: null }) },
      err => { if (live) setState(s => ({ for: id, status: 'error', value: s.value, error: err?.message ?? String(err) })) },
    )
    return () => { live = false }
  }, [id])

  const current = state.for === id
  return {
    status: id == null ? 'idle' : current ? state.status : 'loading',
    value: current || keep ? state.value : undefined,
    error: current ? state.error : null,
    reload: () => setRun(n => n + 1),
    set: next => setState(s => ({ ...s, value: typeof next === 'function' ? next(s.value) : next })),
  }
}
