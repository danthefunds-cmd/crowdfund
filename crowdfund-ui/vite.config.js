import react from '@vitejs/plugin-react'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'

// The API (Laravel) runs on port 8000.
const API = 'http://localhost:8000'

/**
 * After `npm run build`, save a gzipped copy (file.js.gz) of every text file, so the
 * server can send it as-is instead of compressing on every request. Images and fonts
 * are already compressed and are left alone.
 */
function precompress() {
  const TEXT = /\.(js|css|html|svg|json|txt)$/
  let outDir
  return {
    name: 'precompress',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const walk = (dir) =>
        readdirSync(dir).flatMap((name) => {
          const path = join(dir, name)
          return statSync(path).isDirectory() ? walk(path) : [path]
        })
      for (const file of walk(outDir).filter((f) => TEXT.test(f))) {
        const raw = readFileSync(file)
        const gz = gzipSync(raw, { level: 9 })
        if (gz.length < raw.length * 0.9) writeFileSync(`${file}.gz`, gz)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), precompress()],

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
