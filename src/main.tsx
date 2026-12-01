import './systems/audio/music' // (starts on the first key or click)
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { PortfolioDocument } from './content/PortfolioDocument'
import './styles/fonts'
import './styles/global.css'
import './styles/portfolio.css'
import './styles/comic.css'
import './styles/editorial.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// The portfolio as a document is written into index.html at build time (scripts/prerender.mjs); in
// development it isn't, so render it here (same content, same place).
const doc = document.getElementById('portfolio')
if (doc && doc.children.length === 0) createRoot(doc).render(<PortfolioDocument />)
