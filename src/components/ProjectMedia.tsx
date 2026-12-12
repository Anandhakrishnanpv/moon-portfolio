import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Media } from '../content/portfolioData'
import { asset } from '../utils/asset'
import '../styles/media.css'

/**
 * A project's pictures and films (content/portfolio.json → projects[].media, uploaded from the admin panel): the
 * first leads at full width, the rest in pairs. Each is unmasked as it comes into view — a clip opening from the
 * foot while the picture settles from a slight zoom — videos play (muted, looped) only while on screen, and any
 * opens full screen: arrows, Escape, a swipe.
 */
export const mediaUrl = (src: string) => (/^https?:\/\//.test(src) ? src : asset(src))

export function ProjectMedia({ items, title }: { items: Media[]; title: string }) {
  const root = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<number | null>(null)

  useEffect(() => {
    const el = root.current
    if (!el) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    // reveal on entry; play a film only while it's in view
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          const f = e.target as HTMLElement
          if (e.isIntersecting) f.classList.add('is-in')
          const v = f.querySelector('video')
          if (v && !reduce) {
            if (e.intersectionRatio > 0.35) void v.play().catch(() => {})
            else v.pause()
          }
        }
      },
      { threshold: [0, 0.15, 0.35, 0.6] },
    )
    el.querySelectorAll('.pm-item').forEach((n) => io.observe(n))
    return () => io.disconnect()
  }, [items])

  if (!items.length) return null
  return (
    <>
      <div className={`pm pm-n${Math.min(items.length, 4)}`} ref={root}>
        {items.map((m, i) => (
          <figure className={`pm-item${i === 0 ? ' is-lead' : ''}`} key={`${m.src}-${i}`} style={{ '--i': i } as React.CSSProperties}>
            <button type="button" className="pm-frame" onClick={() => setOpen(i)} aria-label={`Open ${m.alt || `${title}, ${m.type} ${i + 1}`} full screen`}>
              {m.type === 'video' ? (
                <video src={mediaUrl(m.src)} muted loop playsInline preload="metadata" aria-label={m.alt} />
              ) : (
                <img src={mediaUrl(m.src)} alt={m.alt} loading="lazy" decoding="async" />
              )}
              <span className="pm-open" aria-hidden>
                {m.type === 'video' ? 'Play' : 'View'} <i>↗</i>
              </span>
            </button>
            {(m.caption || items.length > 1) && (
              <figcaption>
                <span>{String(i + 1).padStart(2, '0')}</span>
                {m.caption}
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      {open !== null &&
        typeof document !== 'undefined' &&
        createPortal(<Viewer items={items} at={open} onClose={() => setOpen(null)} onGo={setOpen} />, document.body)}
    </>
  )
}

function Viewer({ items, at, onClose, onGo }: { items: Media[]; at: number; onClose: () => void; onGo: (i: number) => void }) {
  const m = items[at]
  const n = items.length
  const go = (d: number) => onGo((at + d + n) % n)
  const startX = useRef<number | null>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight' && n > 1) go(1)
      else if (e.key === 'ArrowLeft' && n > 1) go(-1)
    }
    addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', k)
      document.body.style.overflow = prev
      back?.focus?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at])
  return (
    <div
      className="pm-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={m.alt || 'Project media'}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onPointerDown={(e) => (startX.current = e.clientX)}
      onPointerUp={(e) => {
        if (startX.current === null || n < 2) return
        const dx = e.clientX - startX.current
        startX.current = null
        if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1)
      }}
    >
      <div className="pm-stage" key={at}>
        {m.type === 'video' ? <video src={mediaUrl(m.src)} controls autoPlay loop playsInline aria-label={m.alt} /> : <img src={mediaUrl(m.src)} alt={m.alt} />}
      </div>
      <div className="pm-bar">
        <span className="pm-count">
          {String(at + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
        </span>
        <p>{m.caption}</p>
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Previous">
              ←
            </button>
            <button type="button" onClick={() => go(1)} aria-label="Next">
              →
            </button>
          </>
        )}
        <button type="button" ref={closeBtn} onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
    </div>
  )
}
