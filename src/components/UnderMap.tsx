import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { CENTRE, PLANET_R } from '../experience/world/planet'
import { caveBase } from '../experience/terrain/heightfield'
import { caveWay, underLevel, underMap, useUnder, type Place } from '../systems/hud/underMap'
import { view } from '../systems/interaction/view'
import { useMap } from '../systems/map/pauseMap'
import { Key } from './Key'
import '../styles/undermap.css'

/**
 * The map under the ground, drawn: tunnels at their width, chambers with their numbers (names on the big map), the
 * shut ways, the route to the objective, you, and what is hunting you when it can be heard. Centred on you; every
 * point at its true distance and bearing over the little world.
 */
const d0 = new THREE.Vector3(),
  d1 = new THREE.Vector3()
export function drawUnder(g: CanvasRenderingContext2D, o: { k: number; dpr: number; reach: number; names: boolean; upright: number; now: number; find?: (id: string) => void }) {
  const { k, dpr } = o
  const lv = underLevel()
  const up = d0.copy(view.pos).sub(CENTRE)
  const R = up.length()
  up.divideScalar(R)
  const tmp: [number, number] = [0, 0]
  const to = (p: THREE.Vector3): [number, number, number] => {
    d1.copy(p).sub(CENTRE).normalize()
    const c = Math.min(1, Math.max(-1, d1.dot(up)))
    const a = Math.acos(c) * R
    d1.addScaledVector(up, -c)
    const e = d1.dot(view.frame.east),
      s = d1.dot(view.frame.south)
    const h = Math.hypot(e, s) || 1
    tmp[0] = (e / h) * a * k
    tmp[1] = (s / h) * a * k
    return [tmp[0], tmp[1], a]
  }
  g.lineJoin = g.lineCap = 'round'
  const ways = lv === 'nest' ? underMap.ways : lv === 'throat' ? [{ id: 'throat', pts: underMap.throat, w: underMap.throat.map(() => 4.5), gate: null }] : [caveWay(PLANET_R + caveBase(), CENTRE)]
  // twice: the walls, then the open floor over them (so joins are open)
  for (const pass of [0, 1]) {
    g.strokeStyle = g.fillStyle = pass ? '#2c3a4c' : '#8fb3d6'
    if (lv === 'nest')
      for (const p of underMap.places) {
        const [x, y, a] = to(p.at)
        if (a > o.reach + p.r) continue
        g.beginPath()
        g.arc(x, y, (p.r + (pass ? 0 : 1.1)) * k, 0, Math.PI * 2)
        g.fill()
      }
    for (const w of ways) {
      const shut = w.gate && !underMap.open(w.gate)
      for (let i = 0; i < w.pts.length - 1; i += 1) {
        const A = to(w.pts[i])
        if (A[2] > o.reach + 8) continue
        const B = to(w.pts[i + 1])
        g.lineWidth = (w.w[i] * 2 + (pass ? 0 : 2.2)) * k
        g.globalAlpha = shut ? 0.35 : 1
        g.beginPath()
        g.moveTo(A[0], A[1])
        g.lineTo(B[0], B[1])
        g.stroke()
      }
      g.globalAlpha = 1
    }
  }
  if (lv === 'nest') {
    // shut ways: a red bar across
    for (const w of ways)
      if (w.gate && !underMap.open(w.gate)) {
        const m = to(w.pts[Math.floor(w.pts.length / 2)])
        if (m[2] < o.reach) {
          g.fillStyle = '#ff5a5a'
          g.fillRect(m[0] - 5 * dpr, m[1] - 2 * dpr, 10 * dpr, 4 * dpr)
        }
      }
    // the way to the objective
    if (underMap.route.length) {
      g.beginPath()
      let pen = false
      for (const p of underMap.route) {
        const a = to(p)
        if (a[2] > o.reach + 15) break
        if (pen) g.lineTo(a[0], a[1])
        else g.moveTo(a[0], a[1])
        pen = true
      }
      g.strokeStyle = 'rgba(4,5,8,.7)'
      g.lineWidth = 5.5 * dpr
      g.stroke()
      g.strokeStyle = '#f2c14e'
      g.lineWidth = 3 * dpr
      g.stroke()
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (const p of underMap.places) {
      const [x, y, a] = to(p.at)
      if (a > o.reach) continue
      g.save()
      g.translate(x, y)
      g.rotate(o.upright)
      label(g, p, o.names, dpr)
      g.restore()
    }
  }
  const c = underMap.contact
  if (c && lv === 'nest') {
    const [x, y, a] = to(c.at)
    const f = Math.min(1, o.reach / Math.max(a, 1e-3))
    const r = ((o.now / 700) % 1) * 14 * dpr
    g.strokeStyle = '#ff3b3b'
    g.globalAlpha = c.k * (1 - r / (14 * dpr))
    g.lineWidth = 2 * dpr
    g.beginPath()
    g.arc(x * f * 0.94, y * f * 0.94, 4 * dpr + r, 0, Math.PI * 2)
    g.stroke()
    g.globalAlpha = c.k
    g.fillStyle = '#ff3b3b'
    g.beginPath()
    g.arc(x * f * 0.94, y * f * 0.94, 5 * dpr, 0, Math.PI * 2)
    g.fill()
    g.globalAlpha = 1
  }
}
function label(g: CanvasRenderingContext2D, p: Place, names: boolean, dpr: number) {
  if (p.kind === 'junction' && !names) return
  g.fillStyle = p.color
  g.strokeStyle = 'rgba(4,6,10,.9)'
  g.lineWidth = 3 * dpr
  if (p.n) {
    g.font = `700 ${(names ? 15 : 12) * dpr}px 'Geist Variable', ui-sans-serif, sans-serif`
    g.strokeText(String(p.n), 0, names ? -8 * dpr : 0)
    g.fillText(String(p.n), 0, names ? -8 * dpr : 0)
  }
  if (!names) return
  g.font = `500 ${11 * dpr}px 'Geist Variable', ui-sans-serif, sans-serif`
  const words = p.name.split(' ')
  const rows = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [p.name]
  rows.forEach((r, i) => {
    const y = ((p.n ? 7 : 0) + i * 12) * dpr
    g.strokeText(r, 0, y)
    g.fillText(r, 0, y)
  })
}

/** Where you are, over the minimap; a place's name as you come in; what to do. */
export function UnderHud() {
  const { level, place, sub, title, objective } = useUnder()
  const [card, setCard] = useState<typeof title>(null)
  useEffect(() => {
    if (!title) return
    setCard(title)
    const t = setTimeout(() => setCard(null), 4200)
    return () => clearTimeout(t)
  }, [title])
  if (level === 'surface' || level === 'cave') return null
  return (
    <>
      <p className="under-place" role="status">
        <b>{place}</b>
        <span>{sub}</span>
      </p>
      {objective && (
        <section className="objective" role="status">
          <p className="objective__label">Objective</p>
          <p className="objective__text">
            {objective}
            <span className="objective__how">
              <Key action="map" /> <span className="objective__desk">map</span>
            </span>
          </p>
        </section>
      )}
      {card && (
        <div className="under-title" key={card.id}>
          <span>{card.sub}</span>
          <b>{card.name}</b>
        </div>
      )}
    </>
  )
}

/** The big map (Tab), underground. */
export function UnderMapFull() {
  const ref = useRef<HTMLCanvasElement>(null)
  const open = useMap((s) => s.open)
  useEffect(() => {
    const c = ref.current
    if (!c || !open) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    let zoom = Math.min(innerWidth, innerHeight) / 330
    let px = 0,
      py = 0,
      drag: [number, number] | null = null
    const draw = () => {
      c.width = innerWidth * dpr
      c.height = innerHeight * dpr
      const g = c.getContext('2d')!
      g.fillStyle = '#07090d'
      g.fillRect(0, 0, c.width, c.height)
      g.translate(c.width / 2 + px * dpr, c.height / 2 + py * dpr)
      drawUnder(g, { k: zoom * dpr, dpr, reach: 260, names: true, upright: 0, now: performance.now() })
      g.save()
      g.rotate((view.roverHeading * Math.PI) / 180)
      g.fillStyle = '#fff'
      g.beginPath()
      g.moveTo(0, -11 * dpr)
      g.lineTo(8 * dpr, 9 * dpr)
      g.lineTo(0, 4 * dpr)
      g.lineTo(-8 * dpr, 9 * dpr)
      g.fill()
      g.restore()
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom = THREE.MathUtils.clamp(zoom * Math.exp(-e.deltaY * 0.001), 1.2, 9)
      draw()
    }
    const fingers = new Map<number, [number, number]>()
    const spread = () => {
      const [a, b] = [...fingers.values()]
      return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]))
    }
    const down = (e: PointerEvent) => {
      fingers.set(e.pointerId, [e.clientX, e.clientY])
      drag = fingers.size > 1 ? null : [e.clientX - px, e.clientY - py]
    }
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      if (f && fingers.size === 2) {
        const was = spread()
        fingers.set(e.pointerId, [e.clientX, e.clientY])
        const z = THREE.MathUtils.clamp((zoom * spread()) / was, 1.2, 9)
        px *= z / zoom
        py *= z / zoom
        zoom = z
        draw()
        return
      }
      if (!drag) return
      px = e.clientX - drag[0]
      py = e.clientY - drag[1]
      draw()
    }
    const upF = (e: PointerEvent) => {
      fingers.delete(e.pointerId)
      drag = null
    }
    draw()
    c.addEventListener('wheel', wheel, { passive: false })
    c.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', upF)
    addEventListener('pointercancel', upF)
    addEventListener('resize', draw)
    return () => {
      c.removeEventListener('wheel', wheel)
      c.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', upF)
      removeEventListener('pointercancel', upF)
      removeEventListener('resize', draw)
    }
  }, [open])
  return (
    <div className="under-map">
      <canvas ref={ref} />
      <h2>The Nest</h2>
      <button type="button" className="pmap__close" aria-label="Close map" onClick={() => useMap.getState().set(false)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      </button>
      <p className="under-map__touch">Drag to pan, pinch to zoom.</p>
      <p className="under-map__keys">
        Drag to pan, wheel to zoom. <Key action="map" /> to go back.
      </p>
    </div>
  )
}
