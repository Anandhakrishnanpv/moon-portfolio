import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { PORTFOLIO } from '../content/portfolioData'
import { Rich } from '../content/rich'
import { ProjectMedia, mediaUrl } from './ProjectMedia'
import '../styles/showcase.css'

/**
 * "Selected work" as a showcase: each project a tall card — its index as a giant outlined numeral, the name in a
 * condensed display face, the stack as chips. The cards stack as the page scrolls (sticky, each settling a little
 * lower than the last); on hover a card floods with the accent, its first picture opens behind the numeral and a
 * round "Open" follows the pointer. A card opens its case study full screen: the name rising letter by letter, the
 * brief, the figures counting up, the highlights as numbered tiles, the gallery, and on to the next project.
 * Everything comes from content/portfolio.json (the admin panel edits it).
 */
type Project = (typeof PORTFOLIO.projects)[number]
const P = PORTFOLIO.projects
const pad = (n: number) => String(n).padStart(2, '0')

export function WorkShowcase() {
  const [open, setOpen] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  // reveal each card as it comes in (faded, not clipped: a fully clipped card never "intersects")
  useEffect(() => {
    const el = root.current
    if (!el) return
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')), { threshold: 0.15 })
    el.querySelectorAll('.wk-card').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [])
  return (
    <>
      <div className="wk" ref={root} style={{ '--n': P.length } as CSSProperties}>
        {P.map((p, i) => (
          <Card key={p.id || p.title} p={p} i={i} onOpen={() => setOpen(i)} />
        ))}
      </div>
      {open !== null && typeof document !== 'undefined' && createPortal(<Case i={open} onClose={() => setOpen(null)} onGo={setOpen} />, document.body)}
    </>
  )
}

function Card({ p, i, onOpen }: { p: Project; i: number; onOpen: () => void }) {
  const cover = p.media?.find((m) => m.type === 'image') ?? p.media?.[0]
  return (
    <article
      className="wk-card"
      style={{ '--i': i } as CSSProperties}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
        e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
    >
      <button type="button" className="wk-hit" onClick={onOpen} aria-label={`Open the case study: ${p.title}`} />
      <header className="wk-top">
        <span>{p.kind}</span>
        <span>
          {pad(i + 1)} / {pad(P.length)}
        </span>
      </header>
      <div className="wk-mid">
        <span className="wk-num" aria-hidden>
          {pad(i + 1)}
        </span>
        {cover && (
          <span className="wk-cover" aria-hidden>
            {cover.type === 'video' ? (
              <video src={mediaUrl(cover.src)} muted loop autoPlay playsInline />
            ) : (
              <img src={mediaUrl(cover.src)} alt="" loading="lazy" />
            )}
          </span>
        )}
      </div>
      <h3 className="wk-title">{p.title}</h3>
      <p className="wk-sum">{p.summary}</p>
      <p className="wk-foot">
        <span className="wk-chips">
          {p.stack.slice(0, 4).map((s) => (
            <span key={s}>{s}</span>
          ))}
        </span>
        <span className="wk-year">{p.year || p.date}</span>
      </p>
      <span className="wk-go" aria-hidden>
        Open
      </span>
    </article>
  )
}

/** a figure that counts up from zero, keeping its sign and suffix ("92%", "−40%", "15+") */
function Count({ value }: { value: string }) {
  const m = value.match(/^([^\d]*)(\d+(?:\.\d+)?)(.*)$/)
  const ref = useRef<HTMLSpanElement>(null)
  const [v, setV] = useState(m ? 0 : value)
  useEffect(() => {
    if (!m) return
    const end = parseFloat(m[2])
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setV(end)
    let raf = 0
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      const t0 = performance.now()
      const step = (t: number) => {
        const k = Math.min((t - t0) / 1400, 1)
        setV(Math.round(end * (1 - Math.pow(1 - k, 4))))
        if (k < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    })
    if (ref.current) io.observe(ref.current)
    return () => (io.disconnect(), cancelAnimationFrame(raf))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <span ref={ref}>{m ? `${m[1]}${v}${m[3]}` : value}</span>
}

function Case({ i, onClose, onGo }: { i: number; onClose: () => void; onGo: (i: number) => void }) {
  const p = P[i]
  const next = (i + 1) % P.length
  const root = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const [leaving, setLeaving] = useState(false)
  const close = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose()
    setLeaving(true)
    setTimeout(onClose, 650)
  }

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    closeBtn.current?.focus({ preventScroll: true })
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', k)
      document.body.style.overflow = prev
      back?.focus?.({ preventScroll: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // a new project: back to its top, and reveal its sections as they scroll in
  useEffect(() => {
    const el = root.current
    if (!el) return
    el.scrollTo({ top: 0 })
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')), { root: el, threshold: 0.15 })
    el.querySelectorAll('.cs-in').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [i])

  const [lead, ...rest] = p.media ?? []
  const tiles = p.highlights.length ? p.highlights : p.points.slice(1)
  return (
    <div className={`cs${leaving ? ' is-leaving' : ''}`} ref={root} role="dialog" aria-modal="true" aria-labelledby="cs-title" key={i}>
      <nav className="cs-bar">
        <button type="button" ref={closeBtn} onClick={close} className="cs-back">
          <i aria-hidden>←</i> All work
        </button>
        <span className="cs-tags">
          {p.stack.slice(0, 3).map((s) => (
            <span key={s}>{s}</span>
          ))}
        </span>
      </nav>

      <header className="cs-hero">
        <p className="cs-kicker">
          <b>{pad(i + 1)}</b> {p.kind}
        </p>
        <h1 id="cs-title" className="cs-title" aria-label={p.title}>
          {p.title.split(' ').map((w, wi, ws) => (
            <span className="cs-w" key={wi} aria-hidden>
              {[...w].map((ch, ci) => (
                <span key={ci} style={{ '--d': ws.slice(0, wi).join('').length + ci } as CSSProperties}>
                  {ch}
                </span>
              ))}
            </span>
          ))}
        </h1>
        <p className="cs-sub">{p.summary}</p>
        <dl className="cs-meta">
          <div>
            <dt>Project</dt>
            <dd>{p.kind}</dd>
          </div>
          <div>
            <dt>Year</dt>
            <dd>{p.date}</dd>
          </div>
          <div>
            <dt>Stack</dt>
            <dd>{p.stack.join(' · ')}</dd>
          </div>
          {p.links && p.links.length > 0 && (
            <div>
              <dt>Links</dt>
              <dd className="cs-links">
                {p.links.map((l) => (
                  <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                    {l.label} ↗
                  </a>
                ))}
              </dd>
            </div>
          )}
        </dl>
      </header>

      {lead && (
        <figure className="cs-lead cs-in">
          {lead.type === 'video' ? (
            <video src={mediaUrl(lead.src)} muted loop autoPlay playsInline aria-label={lead.alt} />
          ) : (
            <img src={mediaUrl(lead.src)} alt={lead.alt || `${p.title}`} />
          )}
          {lead.caption && <figcaption>{lead.caption}</figcaption>}
        </figure>
      )}

      <section className="cs-sec cs-in">
        <p className="cs-label">
          <b>01</b> Overview
        </p>
        <div className="cs-split">
          <h2>What it is</h2>
          <div>
            <p className="cs-body">
              <Rich text={p.points[0] ?? p.summary} />
            </p>
          </div>
        </div>
      </section>

      {p.stats.length > 0 && (
        <section className="cs-sec cs-in">
          <p className="cs-label">
            <b>02</b> Results
          </p>
          <dl className="cs-stats" style={{ '--c': Math.min(p.stats.length, 4) } as CSSProperties}>
            {p.stats.map((s) => (
              <div key={s.label}>
                <dd>
                  <Count value={s.value} />
                </dd>
                <dt>{s.label}</dt>
              </div>
            ))}
          </dl>
        </section>
      )}

      {tiles.length > 0 && (
        <section className="cs-sec cs-in">
          <p className="cs-label">
            <b>{p.stats.length ? '03' : '02'}</b> What I built
          </p>
          <ol className="cs-tiles">
            {tiles.map((t, k) => (
              <li key={k} style={{ '--k': k } as CSSProperties}>
                <span>{pad(k + 1)}</span>
                <p>
                  <Rich text={t} />
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {rest.length > 0 && (
        <section className="cs-sec cs-in">
          <p className="cs-label">
            <b>—</b> Gallery
          </p>
          <ProjectMedia items={rest} title={p.title} />
        </section>
      )}

      {P.length > 1 && (
        <button type="button" className="cs-next" onClick={() => onGo(next)}>
          <span className="cs-next-k">Next project</span>
          <span className="cs-next-t">{P[next].title}</span>
          <i aria-hidden>→</i>
        </button>
      )}
    </div>
  )
}
