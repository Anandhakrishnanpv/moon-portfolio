import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Multi-page in dev: index.html is the experience; dev/*.html are internal tools (part inspector, etc.).
export default defineConfig({
  plugins: [react()],
  server: { port: 5210, strictPort: true },
  // (source maps 'hidden': written for debugging, not linked from the shipped files)
  build: { target: 'es2022', sourcemap: 'hidden', chunkSizeWarningLimit: 3600 },
  worker: { format: 'es' },
})
