import { CreditFold } from './CreditList'
import { DotNum } from './DotNum'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTour, TOUR_STOPS } from '../systems/tour/tour'
import { SECTION_CONTENT } from '../content/sections'
import { CASE_STUDIES, INTROS, OWNER } from '../content/work'
import { switchMode } from './SiteShell'
import { useReveal } from '../stores/reveal'
import '../styles/tour.css'
import { Wordmark } from './Wordmark'

/**
 * "View the Work": the portfolio as a page scrolled over the live world (systems/tour/tour.ts). Each
 * section is a stop: while you read it the camera holds on its station (experience/camera/tourCamera.ts);
 * as you scroll on into the next, the camera flies there along the moon's curve.
 *
 *   00 the opening — the name, the role, a line on what this is, and the way down
 *   01–06 the sections, text alternating left and right of the station it belongs to; Projects as case
 *         studies (content/work.ts)
 *   07 the closing — contact, large: the e-mail to copy, the links, and the way back into the game
 *
 * Scroll progress → camera: within a section the camera holds for the first 55% and flies to the next
 * over the rest. Type reveals as it enters (masked lines rising, staggered). Native scrolling throughout:
 * keyboard, wheel, touch and screen readers all work; the header's index scrolls to a section.
 */
const HOLD = 0.55

export function Tour() {
  const root = useRef<HTMLDivElement>(null)
  const jump = useTour((s) => s.jump)
  const [side, setSide] = useState<'left' | 'right'>('left')

  // Scroll → progress. The sections' positions are measured once (and again when anything changes size), and the
  // scroll position is read in the scroll event: reading offsetTop every frame, after the frame's other DOM writes,
  // forced the whole long page to lay out again mid-frame (~300 ms of layout over a few seconds of scrolling).
  useEffect(() => {
    const el = root.current!
    let raf = 0
    let tops: number[] = []
    let lastH = 0
    let scrollTop = el.scrollTop
    let viewH = el.clientHeight
    const layout = () => {
      const secs = Array.from(el.querySelectorAll<HTMLElement>('.tour__sec'))
      tops = secs.map((s) => s.offsetTop)
      lastH = secs.length ? secs[secs.length - 1].offsetHeight : 0
      viewH = el.clientHeight
      scrollTop = el.scrollTop
    }
    const measure = () => {
      raf = 0
      if (!tops.length) return
      const anchor = scrollTop + viewH * 0.4
      let i = 0
      while (i < tops.length - 1 && tops[i + 1] <= anchor) i++
      const top = tops[i]
      const next = i < tops.length - 1 ? tops[i + 1] : top + lastH
      const frac = Math.min(1, Math.max(0, (anchor - top) / Math.max(1, next - top)))
      const fly = Math.min(1, Math.max(0, (frac - HOLD) / (1 - HOLD)))
      const p = Math.min(TOUR_STOPS.length - 1, i + fly)
      useTour.getState().setProgress(p)
      if (import.meta.env.DEV) (window as unknown as { __tourProgress: number }).__tourProgress = p // (QA)
      setSide(Math.round(p) % 2 === 0 ? 'left' : 'right')
    }
    const onScroll = () => {
      scrollTop = el.scrollTop // (in the event: the layout is clean here)
      if (!raf) raf = requestAnimationFrame(measure)
    }
    const onResize = () => {
      layout()
      if (!raf) raf = requestAnimationFrame(measure)
    }
    layout()
    measure()
    const ro = new ResizeObserver(onResize)
    ro.observe(el)
    el.querySelectorAll('.tour__sec').forEach((s) => ro.observe(s))
    el.addEventListener('scroll', onScroll, { passive: true })
    addEventListener('resize', onResize)
    // (fonts arriving change the text's height: measure again then)
    void document.fonts?.ready.then(onResize)
    return () => {
      el.removeEventListener('scroll', onScroll)
      removeEventListener('resize', onResize)
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [])

  // Scrolling on up at the very top (the wheel, or a finger pulling down) takes the camera back up to the moon from
  // orbit and the start page, as scrolling out past the rover's farthest does (camera/CameraRig.tsx) — once a
  // deliberate push has gathered there, never from a nudge.
  useEffect(() => {
    const el = root.current!
    let push = 0
    let ty = 0
    const gather = (up: number) => {
      const rv = useReveal.getState()
      if (el.scrollTop > 2 || !rv.started || rv.stage !== 'done') return void (push = 0)
      push += up
      if (push > 260) {
        push = 0
        rv.unstart()
      }
    }
    const onWheel = (e: WheelEvent) => {
      const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      if (d < 0) gather(-d)
      else push = 0
    }
    const onStart = (e: TouchEvent) => void (ty = e.touches[0]?.clientY ?? 0)
    const onMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? ty
      if (y > ty) gather((y - ty) * 1.6)
      else push = 0
      ty = y
    }
    el.addEventListener('wheel', onWheel, { passive: true })
    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
    }
  }, [])

  // The header's index (and entering at a section): scroll there.
  useEffect(() => {
    if (jump === null) return
    const el = root.current!
    const sec = el.querySelectorAll<HTMLElement>('.tour__sec')[jump]
    if (sec) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ top: sec.offsetTop, behavior: reduce || el.scrollTop === 0 ? 'auto' : 'smooth' })
      if (jump === 0 || el.scrollTop === 0) el.scrollTop = sec.offsetTop
    }
    useTour.setState({ jump: null })
  }, [jump])

  // Reveal on entry.
  useEffect(() => {
    const el = root.current!
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) e.target.classList.add('is-in')
      },
      { root: el, threshold: 0.12 },
    )
    el.querySelectorAll('[data-reveal]').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [])

  // Keys scroll the page here (focus it, so arrows / Page Down / Space work at once).
  useEffect(() => {
    root.current?.focus({ preventScroll: true })
  }, [])

  const sections = TOUR_STOPS.slice(1, -1)
  return (
    <div className={`tour is-${side}`} ref={root} tabIndex={-1} aria-label="Portfolio">
      <i className="tour__scrim" aria-hidden />
      <section className="tour__sec tour__hero" aria-labelledby="tour-name">
        <p className="tour__kicker" data-reveal>
          <span>Portfolio</span>
          <span>Vol. 01</span>
          <span>2026</span>
        </p>
        <h2 id="tour-name" className="tour__name">
          {/* (the whole name on one line) */}
          <Line>
            {OWNER.first} <em>{OWNER.last}</em>
          </Line>
        </h2>
        <div className="tour__hero-foot">
          <p className="tour__role" data-reveal style={{ '--d': 2 } as React.CSSProperties}>
            {OWNER.role}
            <span> — building scalable, maintainable software. This portfolio is a small moon: scroll to fly the tour, or take the wheel.</span>
          </p>
          <button type="button" className="tour__cue" onClick={() => useTour.getState().goTo(1)} data-cursor="Scroll">
            <span>Scroll</span>
            <i aria-hidden />
          </button>
        </div>
      </section>

      {sections.map((id, k) => {
        const n = k + 1
        const intro = INTROS[id]
        return (
          <section key={id} className={`tour__sec tour__sec--${n % 2 ? 'right' : 'left'}`} aria-labelledby={`tour-${id}`}>
            <div className="tour__col">
              <p className="tour__kicker" data-reveal>
                <DotNum value={String(n).padStart(2, '0')} size={3.6} boot={false} className="tour__idx" label={`Chapter ${n}`} />
                <span>Chapter {String(n).padStart(2, '0')}</span>
                <span>{intro.kicker}</span>
              </p>
              <h2 id={`tour-${id}`} className="tour__title">
                <Line>
                  <Wordmark text={intro.title} className="is-display" />
                </Line>
              </h2>
              {/* the lead lights up word by word as it comes into view */}
              <p className="tour__lead tour__words" data-reveal style={{ '--d': 1 } as React.CSSProperties}>
                {intro.lead.split(' ').map((w, i) => (
                  <span key={i} style={{ '--w': i } as React.CSSProperties}>
                    {w}{' '}
                  </span>
                ))}
              </p>
              <div className="tour__body" data-reveal style={{ '--d': 2 } as React.CSSProperties}>
                {id === 'projects' ? <CaseStudies /> : SECTION_CONTENT[id]}
              </div>
              {n < sections.length && (
                <button type="button" className="tour__next" onClick={() => useTour.getState().goTo(n + 1)} data-cursor="Next">
                  <span className="tour__idx">{String(n + 1).padStart(2, '0')}</span> {INTROS[sections[n]].title}
                  <i aria-hidden>↓</i>
                </button>
              )}
            </div>
          </section>
        )
      })}

      <section className="tour__sec tour__end" aria-labelledby="tour-contact">
        <p className="tour__kicker" data-reveal>
          <span className="tour__idx">07</span>
          <span>{INTROS.contact.kicker}</span>
        </p>
        <h2 id="tour-contact" className="tour__big">
          <Line>Let’s build</Line>
          <Line delay={1}>
            <em>something</em> together.
          </Line>
        </h2>
        <Email />
        <ul className="tour__links" data-reveal style={{ '--d': 2 } as React.CSSProperties}>
          <li>
            <a href={OWNER.linkedin} target="_blank" rel="noreferrer">
              LinkedIn <i aria-hidden>↗</i>
            </a>
          </li>
          <li>
            <a href={OWNER.github} target="_blank" rel="noreferrer">
              GitHub <i aria-hidden>↗</i>
            </a>
          </li>
          {OWNER.phone && (
            <li>
              <a href={OWNER.phoneHref}>
                {OWNER.phone} <i aria-hidden>↗</i>
              </a>
            </li>
          )}
        </ul>
        <div className="tour__credits" data-reveal style={{ '--d': 3 } as React.CSSProperties}>
          <button type="button" className="tour__explore" onClick={() => switchMode('explore')} data-cursor="Drive">
            <span>Take the wheel</span>
            <small>Explore the moon in the rover</small>
          </button>
          <dl>
            <div>
              <dt>Designed &amp; built by</dt>
              <dd>{OWNER.name}</dd>
            </div>
            <div>
              <dt>Built with</dt>
              <dd>React · Three.js · React Three Fiber · Rapier</dd>
            </div>
            <div>
              <dt>The moon</dt>
              <dd>Procedural regolith after LROC &amp; Apollo surface imagery</dd>
            </div>
          </dl>
        </div>
        <CreditFold />
      </section>
    </div>
  )
}

/** A line of display type that rises into view through a mask. */
function Line({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <span className="line" data-reveal style={{ '--d': delay } as React.CSSProperties}>
      <span>{children}</span>
    </span>
  )
}

function CaseStudies() {
  return (
    <div className="cases">
      {CASE_STUDIES.map((c, i) => (
        <article key={c.id} className="case" aria-labelledby={`case-${c.id}`}>
          <header className="case__head">
            <span className="case__no">{String(i + 1).padStart(2, '0')}</span>
            <h3 id={`case-${c.id}`}>{c.title}</h3>
            <p className="case__meta">
              <span>{c.kind}</span>
              <span>{c.year}</span>
            </p>
          </header>
          <p className="case__summary">{c.summary}</p>
          <dl className="case__stats">
            {c.stats.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
          <ul className="case__points">
            {c.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="case__stack">
            {c.stack.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </p>
        </article>
      ))}
    </div>
  )
}

function Email() {
  const [copied, setCopied] = useState(false)
  return (
    <div className="tour__mail" data-reveal style={{ '--d': 1.5 } as React.CSSProperties}>
      <a href={`mailto:${OWNER.email}`} data-cursor="Write">
        {OWNER.email}
      </a>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(OWNER.email).then(() => {
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
          })
        }}
        data-cursor="Copy"
      >
        {copied ? 'Copied' : 'Copy e-mail'}
      </button>
    </div>
  )
}
