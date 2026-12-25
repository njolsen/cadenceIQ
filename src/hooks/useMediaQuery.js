import { useSyncExternalStore } from 'react'

// Whether a CSS media query matches right now, kept up to date (CIQ-289). For a screen that needs a
// different structure on a phone, not just different styles, so only one of the two is drawn.
export default function useMediaQuery(query) {
  return useSyncExternalStore(
    notify => { const m = window.matchMedia(query); m.addEventListener('change', notify); return () => m.removeEventListener('change', notify) },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
