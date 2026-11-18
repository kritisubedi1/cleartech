import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // `npm run dev:web:share` sends API calls to /api on the same address as the page,
    // so the app also works through a Cloudflare tunnel link (see docs/remote-sessions.md)
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
    allowedHosts: ['.trycloudflare.com'],
  },
})
