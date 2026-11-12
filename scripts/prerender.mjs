// Writes the portfolio document (src/content/PortfolioDocument.tsx) into the built dist/index.html, in
// place of the <!--portfolio--> marker: the content search engines, link previews and screen readers
// read, and the page shown where the 3D world can't run. Runs after `vite build` (npm run build).
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const { PortfolioDocument } = await vite.ssrLoadModule('/src/content/PortfolioDocument.tsx')
  const html = renderToStaticMarkup(createElement(PortfolioDocument))
  const file = 'dist/index.html'
  const page = readFileSync(file, 'utf8')
  if (!page.includes('<!--portfolio-->')) throw new Error('dist/index.html has no <!--portfolio--> marker')
  writeFileSync(file, page.replace('<!--portfolio-->', html))
  console.log(`prerender: portfolio written into ${file} (${(html.length / 1024).toFixed(1)} kB)`)
} finally {
  await vite.close()
}
