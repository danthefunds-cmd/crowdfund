import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The API (Laravel) runs on port 8000.
const API = 'http://localhost:8000'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],

  // `npm run build` puts the site inside Laravel (crowdfund-api/public/app), and Laravel
  // serves it at "/", so the site and the API share one address (e.g. one tunnel).
  base: command === 'build' ? '/app/' : '/',
  build: {
    outDir: '../crowdfund-api/public/app',
    emptyOutDir: true,
  },

  // `npm run dev` (port 5173): forward API calls and uploaded photos to Laravel, so the
  // app can always use relative URLs (/api, /storage) like it does in the built version.
  server: {
    proxy: {
      '/api': API,
      '/storage': API,
    },
  },
}))
