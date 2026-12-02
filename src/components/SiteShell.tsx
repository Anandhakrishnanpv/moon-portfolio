import { useEffect, useRef, useState } from 'react'
import { useTour, type Mode } from '../systems/tour/tour'
import { freeOrientation, goLandscape } from '../systems/input/touchDevice'
import { OWNER } from '../content/work'
import { useWorkSite } from '../stores/workSite'
import { flag } from '../stores/profileFlags'
import '../styles/site.css'

/**
 * The site's shell pieces that need nothing of the 3D world (they run on the start page too):
 *  - switchMode and the curtain: every switch between the game and the page is a wipe, never a cut;
 *  - the cursor; the film grain.
 */


/** Switch between the game and the page: the camera flies between them, nothing cuts. */
export function switchMode(to: Mode, section?: number) {
  // (the work as its own page, the Moon directed through it: stores/workSite.ts — `?x=tour3d` keeps the old tour)
  if (to === 'work' && !flag('tour3d')) return void useWorkSite.getState().show()
  const t = useTour.getState()
  // (from a tap: the only time a browser lets a page go full screen)
  if (to === 'explore') void goLandscape()
  else freeOrientation()
  if (t.mode === to) {
    if (section !== undefined) t.goTo(section)
    return
  }
  // (no curtain: one shot — the camera flies from the one to the other, camera/CameraShot.tsx)
  useTour.getState().setMode(to)
  if (to === 'work') useTour.getState().goTo(section ?? 0)
}

// A tiny store for the curtain (outside React: switchMode is called from anywhere).
const curtainSubs = new Set<(on: boolean) => void>()
/** (kept for a wipe should one be wanted again; switchMode no longer uses it) */
export const curtain = {
  on: false,
  set(on: boolean) {
    this.on = on
    curtainSubs.forEach((f) => f(on))
  },
}

export function Curtain() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    curtainSubs.add(setOn)
    return () => void curtainSubs.delete(setOn)
  }, [])
  return (
    <div className={`curtain${on ? ' is-on' : ''}`} aria-hidden>
      <p className="curtain__name">
        {OWNER.first} <em>{OWNER.last}</em>
      </p>
    </div>
  )
}

/**
 * The cursor (fine pointers only): a dot that follows exactly and a ring that trails it, growing over
 * anything to click with a word for what it does (data-cursor, or "Open" for links and buttons). Hidden
 * while the game has the mouse captured.
 */
export function Cursor() {
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState<string | null>(null)
  const [enabled] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches)
  useEffect(() => {
    if (!enabled) return
    document.documentElement.classList.add('has-cursor')
    let x = innerWidth / 2,
      y = innerHeight / 2,
      rx = x,
      ry = y,
      raf = 0,
      last = performance.now()
    const move = (e: PointerEvent) => {
      x = e.clientX
      y = e.clientY
      const t = (e.target as HTMLElement | null)?.closest?.('a, button, [data-cursor], [role="button"]') as HTMLElement | null
      setLabel(t ? (t.dataset.cursor ?? (t.tagName === 'A' ? 'Open' : '')) : null)
    }
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const k = 1 - Math.exp(-dt * 16)
      rx += (x - rx) * k
      ry += (y - ry) * k
      if (dot.current) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
      if (ring.current) ring.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`
      const hidden = !!document.pointerLockElement
      document.documentElement.classList.toggle('cursor-hidden', hidden)
    }
    const leave = () => document.documentElement.classList.add('cursor-out')
    const enter = () => document.documentElement.classList.remove('cursor-out')
    addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', leave)
    document.addEventListener('pointerenter', enter)
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
      document.removeEventListener('pointerenter', enter)
      document.documentElement.classList.remove('has-cursor')
    }
  }, [enabled])
  if (!enabled) return null
  return (
    <>
      <div ref={ring} className={`cursor-ring${label !== null ? ' is-hover' : ''}${label ? ' has-label' : ''}`} aria-hidden>
        <span>{label}</span>
      </div>
      <div ref={dot} className="cursor-dot" aria-hidden />
    </>
  )
}

/** Film grain over everything (styles/global.css). */
export const Grain = () => <i className="grain" aria-hidden />
