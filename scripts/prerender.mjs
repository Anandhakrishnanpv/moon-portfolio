// Writes the portfolio document (src/content/PortfolioDocument.tsx) into the built dist/index.html, in
// place of the <!--portfolio--> marker: the content search engines, link previews and screen readers
// read, and the page shown where the 3D world can't run. Runs after `vite build` (npm run build).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
try {
  const { PortfolioDocument } = await vite.ssrLoadModule('/src/content/PortfolioDocument.tsx')
  const html = renderToStaticMarkup(createElement(PortfolioDocument))
  const file = 'dist/index.html'
  const page = readFileSync(file, 'utf8')
  if (!page.includes('<!--portfolio-->')) throw new Error('dist/index.html has no <!--portfolio--> marker')
  // Preload the start page's title font (Orbitron 700: what its 600 resolves to), so the title doesn't
  // wait for the stylesheet to be parsed first.
  const font = readdirSync('dist/assets').find((f) => /^orbitron-latin-700-normal-.*\.woff2$/.test(f))
  const preload = font ? `<link rel="preload" as="font" type="font/woff2" href="/assets/${font}" crossorigin />` : ''
  writeFileSync(file, page.replace('<!--portfolio-->', html).replace('<!--preload-fonts-->', preload))
  console.log(`prerender: portfolio written into ${file} (${(html.length / 1024).toFixed(1)} kB)`)
} finally {
  await vite.close()
}
