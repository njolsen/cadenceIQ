// CIQ-133: browser smoke tests. Every main screen is opened in Chromium against a mocked
// Supabase and API (e2e/mock.js), at desktop and phone sizes, and fails on any page error.
// No secrets, no network: the app talks only to the fake Supabase host, which the tests answer.
import { defineConfig, devices } from '@playwright/test'

const PORT = 4173

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.js', // not *.test.js / *.spec.js, which Vitest would pick up
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // The dev server with a fake Supabase: values set here win over any .env.local.
    command: `npx vite --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      PORT: String(PORT),
      VITE_SUPABASE_URL: 'http://fake.supabase.test',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fake',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_BLE_SIM: 'true', // simulated trainer and sensors (services/simBluetooth.js, CIQ-198)
    },
  },
})
