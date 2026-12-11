import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Multi-page in dev: index.html is the experience; dev/*.html are internal tools (part inspector, etc.).
export default defineConfig({
  // (where the site is served from: '/' locally; the repository's folder on GitHub Pages — .github/workflows/pages.yml)
  base: (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BASE_PATH || '/',
  plugins: [react()],
  server: { port: 5210, strictPort: true },
  // (no source maps in the build: 'hidden' still wrote ~12 MB of .map files that were deployed with the site;
  // `vite build --sourcemap` makes them when needed for debugging)
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 3600,
    // (two pages: the site, and the admin panel — admin.html → src/admin, which edits src/content/portfolio.json)
    rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } },
  },
  worker: { format: 'es' },
})
