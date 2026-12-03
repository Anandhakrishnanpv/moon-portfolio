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
  // Preload the start page's display fonts (the name in Fraunces, roman and italic; the counter in Geist
  // Mono), so the name doesn't wait for the stylesheet to be parsed first.
  const fonts = readdirSync('dist/assets').filter((f) =>
    /^(bangers-latin-400-normal|bricolage-grotesque-latin-wght-normal|geist-mono-latin-wght-normal)-.*.woff2$/.test(f),
  )
  const preload = fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" href="${(process.env.BASE_PATH || '/').replace(/\/?$/, '/')}assets/${f}" crossorigin />`).join('')
  // (the page's name in its title, description, previews and structured data: from content/portfolio.json, so an
  // edit in the admin panel reaches them too)
  const { owner } = JSON.parse(readFileSync('src/content/portfolio.json', 'utf8'))
  const named = page.replaceAll('Anandhakrishnan P V', owner.name)
  writeFileSync(file, named.replace('<!--portfolio-->', html).replace('<!--preload-fonts-->', preload))
  console.log(`prerender: portfolio written into ${file} (${(html.length / 1024).toFixed(1)} kB)`)
} finally {
  await vite.close()
}
