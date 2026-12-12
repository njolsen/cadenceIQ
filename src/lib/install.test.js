import { describe, it, expect, vi } from 'vitest'
import { isInstalled, installPlatform, installSteps, captureInstallPrompt, canPromptInstall, onInstallPromptChange, promptInstall } from './install'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'

describe('installPlatform', () => {
  it('knows an iPhone, an iPad that says it is a Mac, Android and the rest', () => {
    expect(installPlatform({ userAgent: IPHONE })).toBe('ios')
    expect(installPlatform({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 })).toBe('ios')
    expect(installPlatform({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 })).toBe('desktop')
    expect(installPlatform({ userAgent: ANDROID })).toBe('android')
    expect(installPlatform()).toBe('desktop')
  })
})

describe('installSteps', () => {
  it('points iPhone riders at Share › Add to Home Screen, and prefers the prompt when there is one', () => {
    expect(installSteps('ios', false)).toMatch(/Share.*Add to Home Screen/)
    expect(installSteps('android', false)).toMatch(/Add to Home screen/)
    expect(installSteps('desktop', false)).toMatch(/install/i)
    expect(installSteps('android', true)).toMatch(/home screen/)
  })
})

describe('isInstalled', () => {
  it('reads iOS standalone and the display-mode query', () => {
    expect(isInstalled({ navigator: { standalone: true } })).toBe(true)
    expect(isInstalled({ navigator: {}, matchMedia: () => ({ matches: true }) })).toBe(true)
    expect(isInstalled({ navigator: {}, matchMedia: () => ({ matches: false }) })).toBe(false)
    expect(isInstalled(null)).toBe(false)
  })
})

describe('the install prompt', () => {
  it('keeps the browser prompt, offers it once and reports the choice', async () => {
    const handlers = {}
    captureInstallPrompt({ addEventListener: (name, fn) => { handlers[name] = fn } })
    const seen = []
    const stop = onInstallPromptChange(v => seen.push(v))
    expect(canPromptInstall()).toBe(false)
    const event = { preventDefault: vi.fn(), prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome: 'accepted' }) }
    handlers.beforeinstallprompt(event)
    expect(event.preventDefault).toHaveBeenCalled()
    expect(canPromptInstall()).toBe(true)
    expect(await promptInstall()).toBe(true)
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(canPromptInstall()).toBe(false)
    expect(await promptInstall()).toBe(false) // used up
    expect(seen).toEqual([true, false])
    stop()
  })
})
