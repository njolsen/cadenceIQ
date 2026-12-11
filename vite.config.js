import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  // Which build a tester's feedback came from (CIQ-31): the commit on Vercel, else 'dev'.
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)) },
  server: {
    port: process.env.PORT ? parseInt(process.env.PORT) : 5173,
    strictPort: true,
    proxy: {
      '/api':  { target: 'http://localhost:3001', changeOrigin: true, timeout: 600000, proxyTimeout: 600000 },
      '/auth': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
})
