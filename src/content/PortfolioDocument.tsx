import { STATIONS } from './stations'
import { SECTION_CONTENT } from './sections'
import { OWNER } from './work'
import { CREDITS, CREDITS_NOTE } from './credits'

/**
 * The whole portfolio as a plain HTML document: the same content as the stations (sections.tsx, from the
 * résumé), in reading order, with real headings. It's written into index.html at build time
 * (scripts/prerender.mjs), outside the app, so it is:
 *  - what search engines and link previews read;
 *  - what screen readers read (it's in the page, visually hidden, behind a skip link);
 *  - the page itself where the 3D world can't run (no WebGL 2, or the GPU gave up: styles/portfolio.css).
 * In development it's rendered by main.tsx instead. No interactivity: plain links only.
 */
const SECTIONS = STATIONS.filter((s) => s.id !== 'start')

export function PortfolioDocument() {
  return (
    <>
      <header className="pf__head">
        <p className="pf__kicker">MOON_POTO · Portfolio</p>
        <h1 className="pf__name">{OWNER.name}</h1>
        <p className="pf__role">{OWNER.role}</p>
        <nav className="pf__nav" aria-label="Portfolio sections">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#pf-${s.id}`}>
              {s.title}
            </a>
          ))}
        </nav>
        <p className="pf__back">
          <a href="#" className="pf__exit">
            Back to the 3D experience
          </a>
        </p>
      </header>
      {SECTIONS.map((s) => (
        <section key={s.id} id={`pf-${s.id}`} className="pf__section" aria-labelledby={`pf-${s.id}-h`}>
          <h2 id={`pf-${s.id}-h`}>{s.title}</h2>
          <div className="panel__body pf__body">{SECTION_CONTENT[s.id]}</div>
        </section>
      ))}
      <footer className="pf__foot">
        <p>The interactive version is a lunar rover exploring a small moon: each section is a station to drive to.</p>
        <h2>Credits</h2>
        <ul>
          {CREDITS.map((c) => (
            <li key={c.title}>
              {c.use}: <a href={c.href}>{c.title}</a>
              {c.by !== c.title && ` by ${c.by}`}, {c.licenceHref ? <a href={c.licenceHref}>{c.licence}</a> : c.licence}
            </li>
          ))}
        </ul>
        <p>{CREDITS_NOTE}</p>
      </footer>
    </>
  )
}
