import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { ShardLevel } from '../../content/shards'
import {
  angleError,
  closeness,
  DRAW_SCALE,
  eye,
  FOV,
  isAligned,
  MAX_DIST,
  MIN_DIST,
  pointTowards,
  posOf,
  rangeError,
  rotate,
  toLocal,
  toWorld,
  VARIANTS,
  VIEW_DIST,
  type BuiltLevel,
  type V3,
  type View,
} from '../../systems/shards/shards'
import { asset } from '../../utils/asset'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

/**
 * Moon Shards' 3D view (components/Shards.tsx owns the screen around it): its own canvas, the game's world paused
 * behind it. An asteroid field off the moon — tumbling rocks of five procedural shapes with real regolith on them,
 * boulders, drifting dust — in front of the moon itself and the Milky Way (textures the start page has already
 * fetched). The whole field may drift about its own axis; the hidden shapes turn with it.
 *
 * Found, a shape's rocks fuse: they light gold, a shock ring and sparks burst from the field, its drawing glows
 * between them, and the view glides onto the answer, upright. In a two-shape field the first stays lit and play goes
 * on. The scanner (a ping from the screen) lights the nearest unfound shape's rocks for a moment and reports which
 * way to drag.
 */
export interface Pointer {
  x: number
  y: number
  range: -1 | 0 | 1
}
interface Props {
  built: BuiltLevel
  level: ShardLevel
  /** Playing (not the briefing, not over). */
  active: boolean
  /** Incremented by the screen for each scanner ping. */
  scan: number
  onClose: (c: number) => void
  onPointer: (p: Pointer | null) => void
  onFound: (k: number, last: boolean) => void
  /** The screen's zoom buttons add to `zoom` (log distance); the frame loop takes it. */
  ctl: { zoom: number }
  /** The opening shot (from the Landing Site): one unbroken camera move off the moon, through the field, onto the start view. */
  intro?: boolean
  onIntroDone?: () => void
  /** The first frame drawn (the opening shot's clock starts here, not while the scene loads). */
  onReady?: () => void
}
/** How long the opening shot runs (s). */
export const INTRO_S = 11

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const wrapDeg = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180

// ── Rock shapes: a lumpy, cratered icosphere; five of them, each its own seed and stretch ──
function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  const xf = x - xi
  const yf = y - yi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const w = zf * zf * (3 - 2 * zf)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  const c = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k)
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
function rockGeometry(seed: number, detail: number) {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const pos = g.attributes.position as THREE.BufferAttribute
  const r = (k: number) => hash(seed, k, seed * 0.37)
  const stretch = new THREE.Vector3(1 + r(1) * 0.5, 0.7 + r(2) * 0.35, 0.8 + r(3) * 0.3)
  // a few craters: dents with a raised rim
  const craters = Array.from({ length: 4 }, (_, i) => ({
    c: new THREE.Vector3(r(10 + i) * 2 - 1, r(20 + i) * 2 - 1, r(30 + i) * 2 - 1).normalize(),
    size: 0.25 + r(40 + i) * 0.3,
  }))
  const colors: number[] = []
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize()
    let h = 0
    let amp = 0.28
    let f = 1.6
    for (let o = 0; o < 4; o++) {
      h += (noise(v.x * f + seed * 3.1, v.y * f, v.z * f) - 0.5) * amp
      amp *= 0.5
      f *= 2.1
    }
    let shade = 0
    for (const cr of craters) {
      const d = v.distanceTo(cr.c) / cr.size
      if (d < 1) {
        h -= (1 - d * d) * 0.16 * cr.size
        shade -= (1 - d) * 0.25
      } else if (d < 1.3) h += (1.3 - d) * 0.08 * cr.size
    }
    const k = 1 + h
    pos.setXYZ(i, v.x * k * stretch.x, v.y * k * stretch.y, v.z * k * stretch.z)
    const c = 0.95 + h * 1.1 + shade
    colors.push(c, c * 0.97, c * 0.92)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

/** A soft round sprite for dust and sparks. */
function dotTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const GOLD = new THREE.Color('#e4ac4c')
/** The backdrop's moon: where it hangs, and its size. */
const MOON_AT: [number, number, number] = [-90, -150, -160]
const MOON_R = 120

function Field({ built, level, active, scan, onClose, onPointer, onFound, ctl, view, intro, onIntroDone, onReady }: Props & { view: View & { vy: number; vp: number; vz: number } }) {
  const { camera, size, scene } = useThree()
  const field = useRef<THREE.Group>(null)
  const keys = useRef(new Set<string>())
  const rock = useLoader(THREE.TextureLoader, asset('textures/moon/regolith-detail.jpg'))
  const dot = useMemo(dotTexture, [])

  // Geometry: five rock shapes for rubble, two finer ones for boulders.
  const geos = useMemo(() => Array.from({ length: VARIANTS }, (_, i) => rockGeometry(i + 1, 2)), [])
  const bigGeos = useMemo(() => [rockGeometry(11, 4), rockGeometry(12, 4)], [])
  useEffect(() => {
    rock.wrapS = rock.wrapT = THREE.RepeatWrapping
    rock.colorSpace = THREE.SRGBColorSpace
    rock.repeat.set(1.5, 1.5)
  }, [rock])
  // One material per hidden shape (it lights when found or scanned), one for the decoys.
  const mats = useMemo(() => {
    const m = () =>
      new THREE.MeshStandardMaterial({ vertexColors: true, map: rock, bumpMap: rock, bumpScale: 2.2, roughness: 0.94, metalness: 0.04, emissive: GOLD, emissiveIntensity: 0 })
    return { shapes: level.shapes.map(m), decoy: m() }
  }, [level, rock])

  // The instanced meshes: per (owner, variant); boulders on their own.
  const groups = useMemo(() => {
    const out: { key: string; geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; idx: number[]; owner: number }[] = []
    const owners = [...level.shapes.map((_, k) => k), -1]
    for (const o of owners)
      for (let v = 0; v < VARIANTS; v++) {
        const idx = built.shards.flatMap((s, i) => (s.target === o && !s.big && s.variant === v ? [i] : []))
        if (idx.length) out.push({ key: `${o}:${v}`, geo: geos[v], mat: o < 0 ? mats.decoy : mats.shapes[o], idx, owner: o })
      }
    for (let v = 0; v < 2; v++) {
      const idx = built.shards.flatMap((s, i) => (s.big && s.variant % 2 === v ? [i] : []))
      if (idx.length) out.push({ key: `big:${v}`, geo: bigGeos[v], mat: mats.decoy, idx, owner: -1 })
    }
    return out
  }, [built, level, geos, bigGeos, mats])
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  // A tint per rock: greys with a little warmth or cold.
  useLayoutEffect(() => {
    const c = new THREE.Color()
    groups.forEach((g, gi) => {
      const m = meshes.current[gi]
      if (!m) return
      g.idx.forEach((si, j) => {
        const h = (si * 0.618) % 1
        c.setRGB(0.78 + h * 0.2, 0.76 + h * 0.18, 0.72 + ((si * 0.37) % 1) * 0.2)
        m.setColorAt(j, c)
      })
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  }, [groups])

  // Each shape's drawing, laid in the plane through the field's centre square to its answer.
  const lines = useMemo(
    () =>
      level.shapes.map((shape, k) => {
        const { r, u } = eye(built.targets[k])
        const s = DRAW_SCALE * built.targets[k].dist
        const pts: number[] = []
        for (const l of shape.lines)
          for (let i = 1; i < l.length; i++) for (const [x, y] of [l[i - 1], l[i]]) pts.push((r[0] * x + u[0] * y) * s, (r[1] * x + u[1] * y) * s, (r[2] * x + u[2] * y) * s)
        // two strokes, traced on when found: a fine bright core, and a wide soft glow round it (made to bloom)
        const geo = new LineSegmentsGeometry().setPositions(pts)
        const core = new LineMaterial({ color: new THREE.Color(2.4, 2.0, 1.3), linewidth: 2.6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
        const glow = new LineMaterial({ color: new THREE.Color(1.3, 0.8, 0.3), linewidth: 11, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
        const a = new LineSegments2(geo, core)
        const b = new LineSegments2(geo, glow)
        a.frustumCulled = b.frustumCulled = false
        const segs = pts.length / 6
        // the corners: stars where the drawing turns (and its ends), the star tracker's points
        const stars: number[] = []
        for (const l of shape.lines)
          l.forEach(([x, y], i) => {
            const prev = l[i - 1]
            const next = l[i + 1]
            let corner = !prev || !next
            if (prev && next) {
              const a1 = Math.atan2(y - prev[1], x - prev[0])
              const a2 = Math.atan2(next[1] - y, next[0] - x)
              corner = Math.abs(wrapDeg(((a2 - a1) * 180) / Math.PI)) > 28
            }
            if (corner && !(i === l.length - 1 && Math.hypot(x - l[0][0], y - l[0][1]) < 1e-3)) stars.push((r[0] * x + u[0] * y) * s, (r[1] * x + u[1] * y) * s, (r[2] * x + u[2] * y) * s)
          })
        const sg = new THREE.BufferGeometry()
        sg.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3))
        return { geo, core, glow, a, b, segs, sg, trace: 0 }
      }),
    [built, level],
  )
  useEffect(
    () => () =>
      lines.forEach((l) => {
        l.geo.dispose()
        l.core.dispose()
        l.glow.dispose()
        l.sg.dispose()
      }),
    [lines],
  )
  const starRefs = useRef<({ material: THREE.Material | THREE.Material[] } | null)[]>([])
  // Each drawing's extent (its units), to frame the last one found beside the result card.
  const boxes = useMemo(
    () =>
      level.shapes.map((shape) => {
        const xs = shape.lines.flat().map((p) => p[0])
        const ys = shape.lines.flat().map((p) => p[1])
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
      }),
    [level],
  )

  // Dust through the field.
  const dust = useMemo(() => {
    const p: number[] = []
    let s = 3
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
    for (let i = 0; i < 1600; i++) {
      const v = new THREE.Vector3(r(), r(), r())
      if (v.lengthSq() > 1) {
        i--
        continue
      }
      v.multiplyScalar(VIEW_DIST * 0.95)
      p.push(v.x, v.y, v.z)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    return g
  }, [])

  // The burst when a shape fuses: a ring and sparks.
  const ring = useRef<THREE.Mesh>(null)
  const sparks = useRef<THREE.Points>(null)
  const SPARKS = 420
  const sparkGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3))
    return g
  }, [])
  const sparkVel = useMemo(() => new Float32Array(SPARKS * 3), [])
  const burst = useRef(-1)

  // State over frames.
  const st = useRef({
    t: 0,
    drift: 0, // the field's angle (degrees)
    driftOn: 1,
    found: level.shapes.map(() => false),
    lock: null as null | { k: number; t: number; from: View; to: View; upFrom: THREE.Vector3; upTo: THREE.Vector3; last: boolean },
    up: new THREE.Vector3(0, 1, 0),
    upBack: 0,
    scanT: -10,
    scanK: -1,
    lastScan: scan,
    intro: 0,
    introDone: false,
    ready: false,
  })
  // the opening shot's path: off the moon's surface (the backdrop's moon), up past the rocks, round to the start
  const shot = useMemo(() => {
    const C = new THREE.Vector3(...MOON_AT)
    const n = C.clone().negate().normalize()
    const side = new THREE.Vector3().crossVectors(n, new THREE.Vector3(0, 1, 0)).normalize()
    // (round the limb, where the field sits just above the horizon: the moon's ground fills the frame below it)
    const at = (k: number, h: number) => C.clone().addScaledVector(n.clone().addScaledVector(side, k).normalize(), MOON_R + h)
    const ground = at(1.32, 2.5)
    const up0 = ground.clone().sub(C).normalize()
    const pts = [
      ground,
      at(1.2, 8),
      at(0.85, 30),
      new THREE.Vector3(-18, -26, 24),
      new THREE.Vector3(5.5, -1.5, 9),
      new THREE.Vector3(-3, 2.2, 5.5),
      new THREE.Vector3(...posOf(built.start)),
    ]
    return { path: new THREE.CatmullRomCurve3(pts, false, 'centripetal'), zero: new THREE.Vector3(), up0, up: new THREE.Vector3() }
  }, [built])

  // Keys (while the level plays): arrows/WASD turn, Q/E or −/= distance, Shift fine.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (/^(Arrow|Key[WASDQE]$|Shift|Minus|Equal|NumpadAdd|NumpadSubtract)/.test(e.code)) {
        keys.current.add(e.code)
        if (e.code.startsWith('Arrow')) e.preventDefault()
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const blur = () => keys.current.clear()
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', blur)
    return () => {
      removeEventListener('keydown', down)
      removeEventListener('keyup', up)
      removeEventListener('blur', blur)
    }
  }, [])

  // A tall screen widens the view so the drawings still fit across.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const a = size.width / Math.max(1, size.height)
    cam.fov = a >= 1 ? FOV * 1.06 : (2 * Math.atan(Math.tan((FOV * 1.06 * Math.PI) / 360) / a) * 180) / Math.PI
    cam.far = 600
    cam.updateProjectionMatrix()
  }, [camera, size])

  const fixedRange = level.rangeTol >= 1
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const v3 = useMemo(() => new THREE.Vector3(), [])
  const s3 = useMemo(() => new THREE.Vector3(), [])
  const ax = useMemo(() => new THREE.Vector3(), [])
  const fieldAxis = useMemo(() => new THREE.Vector3(...built.axis), [built])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    const S = st.current
    if (!S.ready) {
      S.ready = true
      onReady?.()
    }
    S.t += dt
    // The drift (held while a found shape is shown).
    S.driftOn += ((S.lock ? 0 : 1) - S.driftOn) * Math.min(1, dt * 3)
    S.drift += level.drift * dt * S.driftOn
    field.current?.quaternion.setFromAxisAngle(fieldAxis, (S.drift * Math.PI) / 180)
    if (import.meta.env.DEV) Object.assign((window as unknown as { __shards: object }).__shards ?? {}, { drift: S.drift }) // (QA)

    // Input.
    if (active && !S.lock) {
      const k = keys.current
      const fine = k.has('ShiftLeft') || k.has('ShiftRight')
      const speed = fine ? 16 : 64
      let dy = (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0)
      let dp = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0)
      let dz = (k.has('KeyQ') || k.has('Minus') || k.has('NumpadSubtract') ? 1 : 0) - (k.has('KeyE') || k.has('Equal') || k.has('NumpadAdd') ? 1 : 0)
      const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null
      if (pad) {
        const dead = (x: number) => (Math.abs(x) > 0.15 ? x * Math.abs(x) : 0)
        dy -= dead(pad.axes[0] ?? 0)
        dp -= dead(pad.axes[1] ?? 0)
        dz += dead(pad.axes[3] ?? 0) + (pad.buttons[6]?.value ?? 0) - (pad.buttons[7]?.value ?? 0)
      }
      view.yaw = wrapDeg(view.yaw + dy * speed * dt + view.vy)
      view.pitch = Math.max(-78, Math.min(78, view.pitch + dp * speed * dt + view.vp))
      if (!fixedRange) view.dist = Math.max(MIN_DIST, Math.min(MAX_DIST, view.dist * Math.exp(dz * (fine ? 0.25 : 0.8) * dt + view.vz + ctl.zoom)))
      view.vy = view.vp = view.vz = 0
      ctl.zoom = 0

      // How close, to the nearest unfound shape; found when inside both tolerances.
      const local = toLocal(view, built.axis, S.drift)
      let best = 0
      let nearest = -1
      let nearestErr = Infinity
      for (let k2 = 0; k2 < built.targets.length; k2++) {
        if (S.found[k2]) continue
        const T = built.targets[k2]
        const a = angleError(local, T)
        const r = rangeError(local, T)
        best = Math.max(best, closeness(level, a, r))
        if (a < nearestErr) {
          nearestErr = a
          nearest = k2
        }
        if (isAligned(level, a, r)) {
          S.found[k2] = true
          const last = S.found.every(Boolean)
          const to = toWorld(T, built.axis, S.drift)
          S.lock = {
            k: k2,
            t: REDUCED ? 1 : 0,
            from: { yaw: view.yaw, pitch: view.pitch, dist: view.dist },
            to,
            upFrom: S.up.clone(),
            upTo: new THREE.Vector3(...rotate([0, 1, 0], built.axis, S.drift)),
            last,
          }
          burst.current = 0
          startSparks(k2)
          onFound(k2, last)
          break
        }
      }
      onClose(best)
      // The scanner: a new ping lights the nearest unfound shape and points the way for a few seconds.
      if (scan !== S.lastScan) {
        S.lastScan = scan
        S.scanT = 0
        S.scanK = nearest
      }
      if (S.scanT >= 0 && S.scanT < 4.5 && S.scanK >= 0 && !S.found[S.scanK]) {
        onPointer(pointTowards(view, toWorld(built.targets[S.scanK], built.axis, S.drift)))
      } else if (S.scanT >= 4.5 && S.scanT - dt < 4.5) onPointer(null)
    }
    S.scanT += dt

    // Gliding onto a found shape; then, in a two-shape field, play goes on.
    if (S.lock) {
      const L = S.lock
      L.t = Math.min(1, L.t + dt / 0.9)
      const e = 1 - Math.pow(1 - L.t, 3)
      view.yaw = L.from.yaw + wrapDeg(L.to.yaw - L.from.yaw) * e
      view.pitch = L.from.pitch + (L.to.pitch - L.from.pitch) * e
      view.dist = L.from.dist + (L.to.dist - L.from.dist) * e
      S.up.copy(L.upFrom).lerp(L.upTo, e).normalize()
      onClose(1)
      onPointer(null)
      if (L.t >= 1 && !L.last) {
        // (held a moment, then released)
        if (L.t >= 1 && (S.upBack += dt) > 1.4) {
          S.lock = null
          S.upBack = 0
        }
      }
    } else if (S.up.y < 0.9999) S.up.lerp(ax.set(0, 1, 0), Math.min(1, dt * 2)).normalize()

    // The materials: found shapes glow; a scanned one flashes; the strays fade once everything is found.
    const allFound = S.found.every(Boolean)
    mats.shapes.forEach((m, k) => {
      const flash = S.scanK === k && S.scanT < 2.4 ? Math.abs(Math.sin((S.scanT / 1.2) * Math.PI)) * 1.1 : 0
      const target = S.found[k] ? 0.7 : 0
      m.emissiveIntensity += (Math.max(target, flash) - m.emissiveIntensity) * Math.min(1, dt * (flash ? 12 : 4))
    })
    lines.forEach((l, k) => {
      // (at the end only the last shape's drawing: the others' would be strays from this side)
      const on = S.found[k] && (!allFound || S.lock?.k === k)
      // traced on from its first stroke to its last, then held
      l.trace = S.found[k] ? Math.min(1, l.trace + dt / (REDUCED ? 0.01 : 1.1)) : 0
      l.geo.instanceCount = Math.max(0, Math.ceil(l.segs * (1 - Math.pow(1 - l.trace, 2))))
      const o = on ? 1 : 0
      l.core.opacity += (o * 0.95 - l.core.opacity) * Math.min(1, dt * 3)
      l.glow.opacity += (o * 0.2 - l.glow.opacity) * Math.min(1, dt * 3)
      l.core.resolution.set(size.width, size.height)
      l.glow.resolution.set(size.width, size.height)
      const sm = starRefs.current[k]?.material as THREE.PointsMaterial | undefined
      if (sm) {
        sm.opacity += ((on && l.trace > 0.6 ? 1 : 0) - sm.opacity) * Math.min(1, dt * 3)
        sm.size = 0.42 + 0.06 * Math.sin(S.t * 5 + k)
      }
    })

    // The rocks: each tumbles in place (which never spoils the alignment); at the end everything but the last shape
    // (the decoys, the boulders, a shape found earlier) shrinks away.
    const fade = allFound && S.lock ? 1 - Math.pow(1 - S.lock.t, 2) : 0
    groups.forEach((g, gi) => {
      const m = meshes.current[gi]
      if (!m) return
      g.idx.forEach((si, j) => {
        const s = built.shards[si]
        ax.set(...s.axis)
        q.setFromAxisAngle(ax, s.phase + s.spin * S.t * (REDUCED ? 0 : 1))
        const k = s.size * (g.owner !== S.lock?.k ? 1 - fade : 1)
        m4.compose(v3.set(...s.p), q, s3.set(k, k, k))
        m.setMatrixAt(j, m4)
      })
      m.instanceMatrix.needsUpdate = true
    })

    // The burst.
    if (burst.current >= 0) {
      burst.current += dt
      const b = burst.current
      const rm = ring.current
      if (rm) {
        rm.visible = b < 1.4
        rm.position.set(0, 0, 0)
        rm.lookAt(camera.position)
        const k = 0.5 + b * 11
        rm.scale.set(k, k, k)
        ;(rm.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - b / 1.4) * 0.8
      }
      const sp = sparks.current
      if (sp) {
        sp.visible = b < 2.2
        const a = sp.geometry.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < SPARKS; i++) {
          a.setXYZ(i, a.getX(i) + sparkVel[i * 3] * dt, a.getY(i) + sparkVel[i * 3 + 1] * dt, a.getZ(i) + sparkVel[i * 3 + 2] * dt)
          sparkVel[i * 3] *= 1 - dt * 1.2
          sparkVel[i * 3 + 1] *= 1 - dt * 1.2
          sparkVel[i * 3 + 2] *= 1 - dt * 1.2
        }
        a.needsUpdate = true
        ;(sp.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b / 2.2)
      }
    }

    // Solved: the last shape eases into the space the result card leaves (beside it on a wide or short screen, above
    // it otherwise), smaller if it must be, so the card never covers it.
    const cam = camera as THREE.PerspectiveCamera
    const card = S.lock?.last ? document.querySelector('.shards__card')?.getBoundingClientRect() : null
    if (card && card.width && S.lock) {
      const box = boxes[S.lock.k]
      const e = 1 - Math.pow(1 - S.lock.t, 3)
      const W = size.width
      const H = size.height
      const side = card.left > W * 0.45
      const top = 120 // (the level's title)
      const free = side ? { x0: 16, x1: card.left - 24, y0: top, y1: H - 24 } : { x0: 16, x1: W - 16, y0: top, y1: card.top - 20 }
      const ppu = (H / 2) * (DRAW_SCALE / Math.tan((cam.fov * Math.PI) / 360))
      const zoom = Math.min(1, ((free.x1 - free.x0) * 0.94) / ((box.x1 - box.x0) * ppu), ((free.y1 - free.y0) * 0.94) / ((box.y1 - box.y0) * ppu))
      const z = 1 + (zoom - 1) * e
      const cx = W / 2 + ((box.x0 + box.x1) / 2) * ppu * z
      const cy = H / 2 - ((box.y0 + box.y1) / 2) * ppu * z
      cam.zoom = z
      cam.setViewOffset(W, H, (cx - (free.x0 + free.x1) / 2) * e, (cy - (free.y0 + free.y1) / 2) * e, W, H)
      cam.updateProjectionMatrix()
    } else if (cam.view?.enabled || cam.zoom !== 1) {
      cam.clearViewOffset()
      cam.zoom = 1
      cam.updateProjectionMatrix()
    }

    // The camera.
    const p = posOf(view)
    if (intro && !REDUCED) {
      // the opening shot: one move, skimming the moon, up through the field and round onto the start view
      S.intro += dt
      const u = Math.min(1, S.intro / INTRO_S)
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      shot.path.points[shot.path.points.length - 1].set(...p)
      shot.path.getPoint(e, v3)
      camera.position.copy(v3)
      // (looking a little ahead of the move early on, settling on the field's heart)
      shot.path.getPoint(Math.min(1, e + 0.08), s3)
      // (tipped down at first, so the moon's horizon sits in the frame below the field)
      const look = ax.copy(s3).lerp(shot.zero, Math.min(1, 0.6 + e)).addScaledVector(shot.up0, -34 * Math.max(0, 1 - e * 3))
      // (the moon's own up at first, so its horizon is level; a slow roll through the field; level at the end)
      const roll = Math.sin(Math.min(1, e * 1.25) * Math.PI) * 0.18
      shot.up.set(Math.sin(roll), Math.cos(roll), 0).lerp(shot.up0, Math.max(0, 1 - e * 2.2)).normalize()
      camera.up.copy(shot.up)
      camera.lookAt(look)
      if (import.meta.env.DEV) Object.assign(window, { __shardCam: camera, __shardScene: scene }) // (QA)
      if (u >= 1 && !S.introDone) {
        S.introDone = true
        onIntroDone?.()
      }
      return
    }
    if (intro && !S.introDone) {
      // (reduced motion: no shot)
      S.introDone = true
      onIntroDone?.()
    }
    camera.position.set(...p)
    camera.up.copy(S.up)
    camera.lookAt(0, 0, 0)
  })

  /** Sparks from a found shape's rocks (in world space: the field's turn applied), flying outwards. */
  function startSparks(k: number) {
    const own = built.shards.filter((s) => s.target === k)
    const a = sparkGeo.attributes.position as THREE.BufferAttribute
    const turn = st.current.drift
    for (let i = 0; i < SPARKS; i++) {
      const s = own[Math.floor(Math.random() * own.length)]
      const w: V3 = rotate(s.p, built.axis, turn)
      a.setXYZ(i, w[0], w[1], w[2])
      const out = new THREE.Vector3(...w).normalize().multiplyScalar(1.5 + Math.random() * 4)
      out.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2.5))
      sparkVel.set([out.x, out.y, out.z], i * 3)
    }
    a.needsUpdate = true
  }

  return (
    <>
      <group ref={field}>
        {groups.map((g, gi) => (
          <instancedMesh
            key={g.key}
            ref={(m) => {
              meshes.current[gi] = m
            }}
            args={[g.geo, g.mat, g.idx.length]}
            frustumCulled={false}
          />
        ))}
        {lines.map((l, k) => (
          <group key={k}>
            <primitive object={l.b} />
            <primitive object={l.a} />
            <points
              geometry={l.sg}
              ref={(pt) => {
                starRefs.current[k] = pt
              }}
              frustumCulled={false}
            >
              <pointsMaterial map={dot} color={new THREE.Color(2.6, 2.2, 1.5)} size={0.42} sizeAttenuation transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
            </points>
          </group>
        ))}
        <points geometry={dust}>
          <pointsMaterial map={dot} color="#d9c7a6" size={0.07} sizeAttenuation transparent opacity={0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
      </group>
      <mesh ref={ring} visible={false}>
        <ringGeometry args={[0.96, 1, 128]} />
        <meshBasicMaterial color={new THREE.Color(2, 1.6, 0.8)} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
      <points ref={sparks} geometry={sparkGeo} visible={false} frustumCulled={false}>
        <pointsMaterial map={dot} color={new THREE.Color(2.2, 1.7, 0.9)} size={0.18} sizeAttenuation transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </>
  )
}

/** The backdrop: the moon close by, the Milky Way and stars behind. */
function Backdrop() {
  const [moon, sky] = useLoader(THREE.TextureLoader, [asset('textures/moon/moon-color-1k.jpg'), asset('textures/planets/milky-way.jpg')])
  useEffect(() => {
    moon.colorSpace = THREE.SRGBColorSpace
    sky.colorSpace = THREE.SRGBColorSpace
  }, [moon, sky])
  const stars = useMemo(() => {
    const p: number[] = []
    const c: number[] = []
    let s = 7
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
    const col = new THREE.Color()
    for (let i = 0; i < 1400; i++) {
      const v = new THREE.Vector3(r(), r(), r()).normalize().multiplyScalar(300)
      p.push(v.x, v.y, v.z)
      col.setHSL(0.08 + (r() + 1) * 0.3, 0.35, 0.65 + (r() + 1) * 0.15)
      c.push(col.r, col.g, col.b)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    return g
  }, [])
  return (
    <>
      <mesh>
        <sphereGeometry args={[420, 48, 24]} />
        <meshBasicMaterial map={sky} side={THREE.BackSide} color={new THREE.Color(0.55, 0.55, 0.62)} depthWrite={false} />
      </mesh>
      <points geometry={stars}>
        <pointsMaterial vertexColors size={1.6} sizeAttenuation={false} transparent opacity={0.85} depthWrite={false} />
      </points>
      {/* the moon, big below the field (its far side to the sun, a crescent from most views) */}
      <mesh position={MOON_AT} rotation={[0.3, 2.2, 0]}>
        <sphereGeometry args={[MOON_R, 128, 64]} />
        <meshStandardMaterial map={moon} bumpMap={moon} bumpScale={3} color="#a9a49b" roughness={1} metalness={0} />
      </mesh>
    </>
  )
}

/** A soft bloom: only what's brighter than white glows (the traced drawings, their stars, the fused rocks, the sparks). */
function Bloom() {
  const { gl, scene, camera, size } = useThree()
  const fx = useMemo(() => {
    const c = new EffectComposer(gl)
    c.addPass(new RenderPass(scene, camera))
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.95)
    c.addPass(bloom)
    c.addPass(new OutputPass())
    return c
  }, [gl, scene, camera])
  useEffect(() => {
    fx.setPixelRatio(gl.getPixelRatio())
    fx.setSize(size.width, size.height)
  }, [fx, gl, size])
  useEffect(() => () => fx.dispose(), [fx])
  useFrame((_, dt) => fx.render(dt), 1)
  return null
}

export default function ShardScene(props: Props) {
  // The view and the pending turn and zoom from the pointer, shared with the frame loop.
  const view = useMemo(() => ({ ...props.built.start, vy: 0, vp: 0, vz: 0 }), [props.built])
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef(0)
  if (import.meta.env.DEV) Object.assign(window, { __shards: { view, built: props.built } }) // (QA: steer to the answers)
  return (
    <div
      className="shards__stage"
      onPointerDown={(e) => {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        pinch.current = 0
      }}
      onPointerMove={(e) => {
        const p = pointers.current.get(e.pointerId)
        if (!p) return
        const all = [...pointers.current.values()]
        if (all.length >= 2) {
          // two fingers: pinch for distance
          const [a, b] = all
          const before = Math.hypot(a.x - b.x, a.y - b.y)
          p.x = e.clientX
          p.y = e.clientY
          const after = Math.hypot(a.x - b.x, a.y - b.y)
          if (before > 0 && after > 0) view.vz -= Math.log(after / before)
          return
        }
        // (a full screen's width turns the field about 200°; finer with Shift)
        const k = (200 / Math.max(320, innerWidth)) * (e.shiftKey ? 0.3 : 1)
        view.vy -= (e.clientX - p.x) * k
        view.vp += (e.clientY - p.y) * k
        p.x = e.clientX
        p.y = e.clientY
      }}
      onPointerUp={(e) => pointers.current.delete(e.pointerId)}
      onPointerCancel={(e) => pointers.current.delete(e.pointerId)}
      onWheel={(e) => {
        view.vz += Math.max(-0.25, Math.min(0.25, e.deltaY * 0.0012))
      }}
    >
      <Canvas dpr={[1, 1.5]} camera={{ fov: FOV, near: 0.1, far: 600, position: [0, 0, VIEW_DIST] }} gl={{ antialias: true }}>
        <color attach="background" args={['#04050a']} />
        <ambientLight intensity={0.5} />
        <hemisphereLight args={['#9fb0d8', '#3a2c20', 0.8]} />
        <directionalLight position={[60, 40, 30]} intensity={6} color="#fff2dc" />
        <directionalLight position={[-40, -10, -50]} intensity={1.4} color="#7f96d0" />
        <Backdrop />
        <Field {...props} view={view} />
        <Bloom />
      </Canvas>
    </div>
  )
}

