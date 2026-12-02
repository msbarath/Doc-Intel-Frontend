import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// fileURLToPath decodes URL-escaped characters and returns a native Windows
// path, so project folders containing spaces or '&' resolve correctly in
// both `vite dev` and `vite build` (a plain '/src' alias breaks Vite's
// URL-to-file mapping on such paths).
const srcDir = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': srcDir,
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': {
        // Use 127.0.0.1 explicitly so both localhost and 127.0.0.1 dev URLs
        // share the same backend target without extra CORS configuration.
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: [],
  },
})
