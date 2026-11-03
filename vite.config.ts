import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Multi-page in dev: index.html is the experience; dev/*.html are internal tools (part inspector, etc.).
export default defineConfig({
  plugins: [react()],
  server: { port: 5210, strictPort: true },
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 2000 },
  worker: { format: 'es' },
})
