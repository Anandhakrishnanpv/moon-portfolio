import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { underLevel, underMap, useUnder, type Place } from '../../systems/hud/underMap'
import type { RoverPose } from '../rover/RoverVehicle'
import { at, nestEdges, nodes, type Edge } from './nest'
import { CHAMBERS, type GateId } from './plan'
import { gateOpen, useHollow } from './progress'
import { chamberFrame } from './kit'
import { axial, type Throat } from './throat'
import { skipWhenHidden } from './skipHidden'
import { surfaceUniforms } from './surface'

/**
 * Finding your way down here: what the minimap draws (systems/hud/underMap.ts), what each place is called, the next
 * thing to do and the way to it through the tunnels, and the name over every chamber's door.
 */
const V3 = THREE.Vector3
const short = (n: string) => n.split(' — ')[0]
const ROLE: Record<string, string> = { forest: 'Crystal growths', fallen: 'What was left behind', observatory: 'Something listens', lake: 'Still water', brood: 'Their young', larder: 'Do not look closely', heart: 'The end of the road', testing: 'Human subjects', plaza: 'Under the Throat' }
export const placeName = (id: string) => {
  const c = CHAMBERS.find((x) => x.key === id)
  if (c) return short(c.name)
  const n = nodes.find((x) => x.id === id)
  return n?.name ?? (id.startsWith('hub') ? `Junction ${+id.slice(3) + 1}` : id)
}
/** Straight-line costs over the tunnels: the way from a point to a place. */
export type Step = { e: Edge; from: string }
export function wayThrough(a: string, b: string): Step[] | null {
  const d = new Map([[a, 0]])
  const prev = new Map<string, Step>()
  const done = new Set<string>()
  for (;;) {
    let i: string | null = null
    for (const [k, v] of d) if (!done.has(k) && (i === null || v < d.get(i)!)) i = k
    if (i === null) return null
    if (i === b) break
    done.add(i)
    for (const e of nestEdges()) {
      if (e.a !== i && e.b !== i) continue
      if (e.gate && !gateOpen(e.gate)) continue
      const to = e.a === i ? e.b : e.a
      const v = d.get(i)! + e.len
      if (v < (d.get(to) ?? 1e9)) {
        d.set(to, v)
        prev.set(to, { e, from: i })
      }
    }
  }
  const out: Step[] = []
  for (let k = b; k !== a; ) {
    const s = prev.get(k)!
    out.unshift(s)
    k = s.from
  }
  return out
}
/** Where `p` is in the network: the nearest tunnel point. */
export function locate(p: THREE.Vector3) {
  let best: { e: Edge; i: number; d: number } | null = null
  for (const e of nestEdges())
    for (let i = 0; i < e.pts.length; i++) {
      const d = e.pts[i].p.distanceToSquared(p)
      if (!best || d < best.d) best = { e, i, d }
    }
  return best!
}
/** The way from a point to a place, as points. */
export function routeTo(p: THREE.Vector3, goal: string): THREE.Vector3[] {
  const l = locate(p)
  const pts: THREE.Vector3[] = []
  if (l.e.a !== goal && l.e.b !== goal) {
    const wa = wayThrough(l.e.a, goal),
      wb = wayThrough(l.e.b, goal)
    const len = (w: Step[] | null) => (w ? w.reduce((s, x) => s + x.e.len, 0) : 1e9)
    const la = len(wa) + l.i * 2.4,
      lb = len(wb) + (l.e.pts.length - 1 - l.i) * 2.4
    const w = la < lb ? wa : wb
    if (!w) return pts
    const own = la < lb ? l.e.pts.slice(0, l.i + 1).reverse() : l.e.pts.slice(l.i)
    pts.push(...own.map((q) => q.p))
    for (const s of w) pts.push(...(s.from === s.e.a ? s.e.pts : [...s.e.pts].reverse()).map((q) => q.p))
  } else pts.push(...(l.e.b === goal ? l.e.pts.slice(l.i) : l.e.pts.slice(0, l.i + 1).reverse()).map((q) => q.p))
  return pts
}
/** What to do next, in the gates' order. */
function nextGoal(open: GateId[], seen: string[]): { id: string; text: string } | null {
  if (!seen.includes('dormitories')) return { id: 'dormitories', text: 'Search the Crew Dormitories' }
  if (!seen.includes('surveillance')) return { id: 'surveillance', text: 'Find the Earth Surveillance Centre' }
  if (!open.includes('command-seal')) return { id: 'ai', text: 'Reach the AI Control Room' }
  if (!open.includes('military')) return { id: 'command', text: 'Stand on the Main Command Bridge' }
  if (!open.includes('rift-bridges')) return { id: 'hangar', text: 'Throw the power relay in the Main Aircraft Hangar' }
  if (!open.includes('last-descent')) return { id: 'core', text: 'Restart the Central Power Core' }
  if (!seen.includes('heart')) return { id: 'heart', text: 'Descend to the Heart of the Moon' }
  return null
}
function sign(name: string, n: number, color: string) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 192
  const g = c.getContext('2d')!
  g.fillStyle = '#0b0d10'
  g.fillRect(0, 0, 1024, 192)
  g.strokeStyle = color
  g.lineWidth = 6
  g.strokeRect(8, 8, 1008, 176)
  g.fillStyle = color
  g.fillRect(8, 8, 150, 176)
  g.fillStyle = '#0b0d10'
  g.font = '700 104px ui-monospace, Consolas, monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n).padStart(2, '0'), 83, 100)
  g.fillStyle = '#e9ecef'
  const t = name.toUpperCase()
  let s = 74
  do g.font = `600 ${s--}px 'Geist Variable', ui-sans-serif, sans-serif`
  while (g.measureText(t).width > 810)
  g.fillText(t, 590, 100)
  // (old: scuffed)
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 260; i++) {
    g.globalAlpha = Math.random() * 0.5
    g.fillRect(Math.random() * 1024, Math.random() * 192, Math.random() * 26, 1 + Math.random() * 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
const COLORS: Record<string, string> = { A: '#9fd8ff', B: '#9fd8ff', C: '#8fc4ff', J: '#9ad8ff', D: '#b8f3ff', L: '#8fe0a0', E: '#ffcf8a', H: '#ff8a7a', I: '#ffb347', F: '#ffb347', G: '#7fe0e8', K: '#ff6a70' }

export function Navigator({ pose, throat }: { pose: React.RefObject<RoverPose>; throat: Throat }) {
  const signs = useMemo(() => {
    const root = new THREE.Group()
    const own: { dispose: () => void }[] = []
    for (const c of CHAMBERS) {
      if (c.key === 'heart') continue
      const f = chamberFrame(c)
      const tex = sign(short(c.name), c.n, COLORS[c.district])
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, color: 0xb8bcc2 })
      const geo = new THREE.PlaneGeometry(4.9, 0.92)
      const plate = new THREE.Mesh(geo, m)
      const g = new THREE.Group()
      g.add(plate)
      // (hung in the arch of the way in, over the ramp)
      g.position.copy(f.origin).addScaledVector(f.z, c.r + 4).addScaledVector(f.up, 3.6)
      g.quaternion.copy(f.q)
      root.add(g)
      own.push(tex, m, geo)
    }
    skipWhenHidden(root)
    return { root, own }
  }, [])
  useEffect(() => () => signs.own.forEach((o) => o.dispose()), [signs])
  useEffect(() => {
    underMap.ways = nestEdges().map((e) => ({ id: e.id, pts: e.pts.map((p) => p.p), w: e.pts.map((p) => p.w), gate: e.gate ?? null }))
    // (each chamber's own way in)
    for (const c of CHAMBERS) {
      if (c.key === 'heart') continue
      const m = nodes.find((n) => n.id === c.key)!
      const a = at(m.rho, m.th),
        b = at(c.rho, c.theta)
      underMap.ways.push({ id: 'in-' + c.key, pts: [0, 0.25, 0.5, 0.75, 1].map((k) => a.clone().lerp(b, k)), w: [5, 5, 5, 5, 5], gate: null })
    }
    const P: Place[] = []
    for (const c of CHAMBERS) P.push({ id: c.key, name: short(c.name), n: c.n, at: at(c.rho, c.theta), r: c.key === 'heart' ? 22 : c.r, kind: 'chamber', color: COLORS[c.district] })
    for (const n of nodes) if (n.kind !== 'mouth' && n.kind !== 'heart') P.push({ id: n.id, name: placeName(n.id), at: at(n.rho, n.th), r: n.r, kind: n.kind === 'hub' ? 'junction' : 'cavern', color: n.kind === 'hub' ? '#8fa7c4' : '#9be0b0' })
    underMap.places = P
    underMap.throat = []
    for (let s = 0; s <= throat.L; s += 2) underMap.throat.push(axial(throat.phiAt(s), 20, throat.radiusAt(s)))
    underMap.open = (g) => gateOpen(g as GateId)
    if (import.meta.env.DEV) (window as unknown as { __under?: unknown }).__under = { underMap, useUnder, routeTo, locate }
    return () => {
      underMap.ways = []
      underMap.places = []
    }
  }, [throat])
  const st = useRef({ tick: 0, route: 0, title: '', id: 0, goal: '' })
  useFrame(({ camera }, dt) => {
    const s = st.current
    s.tick -= dt
    const level = underLevel()
    signs.root.visible = level === 'nest'
    if (level === 'nest')
      for (const g of signs.root.children) {
        g.visible = g.position.distanceToSquared(camera.position) < 55 * 55
        const m = (g.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial
        m.color.setScalar(0.6 * Math.min(1, surfaceUniforms.uLit.value))
      }
    if (s.tick > 0 || !pose.current.ready) return
    s.tick = 0.25
    const P = pose.current.position
    const H = useHollow.getState()
    // ── Where you are ──
    let place = '',
      sub = ''
    if (level === 'throat') {
      place = 'The Throat'
      sub = 'The way down'
    } else if (level === 'nest') {
      let bd = 1e9,
        best: Place | null = null
      for (const q of underMap.places) {
        const d = q.at.distanceTo(P) - q.r
        if (d < (q.kind === 'chamber' ? 1 : 3) && d < bd) {
          bd = d
          best = q
        }
      }
      if (best) {
        place = best.name
        sub = best.n ? `Chamber ${String(best.n).padStart(2, '0')}` : (ROLE[best.id] ?? 'Junction')
      } else {
        const l = locate(P)
        place = 'Tunnel'
        sub = `${placeName(l.e.a)} – ${placeName(l.e.b)}`
      }
      if (best && best.kind !== 'junction' && s.title !== best.id) {
        s.title = best.id
        useUnder.setState({ title: { id: ++s.id, name: place, sub } })
      } else if (!best || bd > 0) s.title = best ? s.title : ''
    }
    const goal = level === 'throat' || level === 'nest' ? nextGoal(H.open, H.seen) : null
    const u = useUnder.getState()
    if (u.level !== level || u.place !== place || u.sub !== sub || u.objective !== (goal?.text ?? '')) useUnder.setState({ level, place, sub, objective: goal?.text ?? '' })
    // ── The way ──
    s.route -= 0.25
    if (level === 'nest' && goal && (s.route <= 0 || s.goal !== goal.id)) {
      s.route = 1
      s.goal = goal.id
      const c = underMap.places.find((q) => q.id === goal.id)!
      underMap.goal = { at: c.at, name: c.name }
      underMap.route = [...routeTo(P, goal.id), c.at]
    } else if (level !== 'nest') {
      underMap.route = []
      underMap.goal = null
    }
  })
  void V3
  return <primitive object={signs.root} />
}
