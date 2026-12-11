import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { ShardLevel } from '../../content/shards'
import { closeness, DRAW_SCALE, eye, FOV, VIEW_DIST, viewError, type BuiltLevel } from '../../systems/shards/shards'

/**
 * Moon Shards' 3D view (components/Shards.tsx owns the screen around it): its own small canvas, the game's world
 * paused behind it. The fragments are one instanced mesh of faceted rock; the sun is fixed in the cloud's space, so
 * turning the cloud turns its light. Inside the tolerance the view glides onto the answer, the stray fragments
 * shrink away and the drawing lights up between the rest.
 */
interface Props {
  built: BuiltLevel
  level: ShardLevel
  active: boolean
  onClose: (c: number) => void
  onAligned: () => void
}

const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const wrapDeg = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180

function Cloud({ built, level, active, onClose, onAligned, view }: Props & { view: { yaw: number; pitch: number; vy: number; vp: number } }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const line = useRef<THREE.LineSegments>(null)
  const { camera, size } = useThree()
  const keys = useRef(new Set<string>())
  const lock = useRef<{ t: number; from: { yaw: number; pitch: number } } | null>(null)
  const aligned = useRef(false)
  // The drawing's extent (its units), to frame it beside the result card once solved.
  const box = useMemo(() => {
    const xs = level.lines.flat().map((p) => p[0])
    const ys = level.lines.flat().map((p) => p[1])
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }, [level])

  // The rock: a faceted lump, warm grey, lit gold when the shape is found.
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 0), [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b8b2a6', roughness: 0.86, metalness: 0.05, flatShading: true, emissive: '#d9a84a', emissiveIntensity: 0 }), [])
  // Each fragment's resting transform (non-uniform: shards, not balls).
  const mats = useMemo(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    return built.shards.map((s, i) => {
      e.set(...s.rot)
      q.setFromEuler(e)
      const k = 0.7 + ((i * 0.618) % 1) * 0.6
      return m.compose(new THREE.Vector3(...s.p), q, new THREE.Vector3(s.size * 1.25, s.size * k, s.size * 0.8)).clone()
    })
  }, [built])
  useLayoutEffect(() => {
    const im = mesh.current
    if (!im) return
    mats.forEach((m, i) => im.setMatrixAt(i, m))
    im.instanceMatrix.needsUpdate = true
  }, [mats])

  // The drawing, laid in the plane through the cloud's centre square to the answer (where it reads, it sits under the fragments).
  const lineGeo = useMemo(() => {
    const { r, u } = eye(built.secret.yaw, built.secret.pitch)
    const k = DRAW_SCALE * VIEW_DIST
    const pts: number[] = []
    for (const l of level.lines)
      for (let i = 1; i < l.length; i++)
        for (const [x, y] of [l[i - 1], l[i]]) pts.push((r[0] * x + u[0] * y) * k, (r[1] * x + u[1] * y) * k, (r[2] * x + u[2] * y) * k)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [built, level])

  // The keys (arrows or WASD; Shift for fine turns), while the level plays.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (/^(Arrow|Key[WASD]$|Shift)/.test(e.code)) {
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

  // A tall screen widens the view so the drawing still fits across.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const a = size.width / Math.max(1, size.height)
    cam.fov = a >= 1 ? FOV * 1.06 : (2 * Math.atan(Math.tan((FOV * 1.06 * Math.PI) / 360) / a) * 180) / Math.PI
    cam.updateProjectionMatrix()
  }, [camera, size])

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05)
    if (active && !lock.current) {
      // Keys and the controller's left stick turn the view; a drag adds its own turn (view.vy/vp, from the pointer).
      const k = keys.current
      const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? 16 : 64
      let dy = (k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyD') ? 1 : 0)
      let dp = (k.has('ArrowUp') || k.has('KeyW') ? 1 : 0) - (k.has('ArrowDown') || k.has('KeyS') ? 1 : 0)
      const pad = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null
      if (pad) {
        const ax = Math.abs(pad.axes[0]) > 0.15 ? pad.axes[0] : 0
        const ay = Math.abs(pad.axes[1]) > 0.15 ? pad.axes[1] : 0
        dy -= ax * Math.abs(ax)
        dp -= ay * Math.abs(ay)
      }
      view.yaw = wrapDeg(view.yaw + dy * speed * dt + view.vy)
      view.pitch = Math.max(-78, Math.min(78, view.pitch + dp * speed * dt + view.vp))
      view.vy = 0
      view.vp = 0
      const err = viewError(view, built.secret)
      onClose(closeness(err))
      if (err < level.tolerance && !aligned.current) {
        aligned.current = true
        lock.current = { t: REDUCED ? 1 : 0, from: { yaw: view.yaw, pitch: view.pitch } }
        onAligned()
      }
    }
    // Gliding onto the answer.
    if (lock.current) {
      const L = lock.current
      L.t = Math.min(1, L.t + dt / 0.8)
      const e = 1 - Math.pow(1 - L.t, 3)
      view.yaw = L.from.yaw + wrapDeg(built.secret.yaw - L.from.yaw) * e
      view.pitch = L.from.pitch + (built.secret.pitch - L.from.pitch) * e
      onClose(1)
      mat.emissiveIntensity = 0.55 * e
      const lm = line.current?.material as THREE.LineBasicMaterial | undefined
      if (lm) lm.opacity = 0.85 * Math.max(0, (L.t - 0.4) / 0.6)
      // (the strays shrink away)
      const im = mesh.current
      if (im) {
        const m = new THREE.Matrix4()
        const s = new THREE.Matrix4()
        built.shards.forEach((sh, i) => {
          if (sh.real) return
          m.copy(mats[i])
          const p = new THREE.Vector3().setFromMatrixPosition(m)
          s.makeScale(1 - e, 1 - e, 1 - e)
          m.setPosition(0, 0, 0).premultiply(s).setPosition(p)
          im.setMatrixAt(i, m)
        })
        im.instanceMatrix.needsUpdate = true
      }
    }
    // Solved: the shape eases into the space the result card leaves (beside it on a wide or short screen, above
    // it otherwise), smaller if it must be, so the card never covers it.
    const cam = camera as THREE.PerspectiveCamera
    const card = lock.current ? document.querySelector('.shards__card')?.getBoundingClientRect() : null
    if (card && card.width) {
      const e = 1 - Math.pow(1 - lock.current!.t, 3)
      const W = size.width
      const H = size.height
      const side = card.left > W * 0.45
      const top = 112 // (the level's title)
      const free = side ? { x0: 16, x1: card.left - 24, y0: top, y1: H - 24 } : { x0: 16, x1: W - 16, y0: top, y1: card.top - 20 }
      // pixels per drawing unit at zoom 1
      const ppu = (H / 2) * (DRAW_SCALE / Math.tan((cam.fov * Math.PI) / 360))
      const bw = (box.x1 - box.x0) * ppu
      const bh = (box.y1 - box.y0) * ppu
      const zoom = Math.min(1, ((free.x1 - free.x0) * 0.94) / bw, ((free.y1 - free.y0) * 0.94) / bh)
      const z = 1 + (zoom - 1) * e
      // where the drawing's centre lands, and where it should
      const cx = W / 2 + ((box.x0 + box.x1) / 2) * ppu * z
      const cy = H / 2 - ((box.y0 + box.y1) / 2) * ppu * z
      const dx = (cx - (free.x0 + free.x1) / 2) * e
      const dy = (cy - (free.y0 + free.y1) / 2) * e
      cam.zoom = z
      cam.setViewOffset(W, H, dx, dy, W, H)
    } else if (cam.view?.enabled || cam.zoom !== 1) {
      cam.clearViewOffset()
      cam.zoom = 1
    }
    cam.updateProjectionMatrix()
    const { pos } = eye(view.yaw, view.pitch)
    camera.position.set(...pos)
    camera.up.set(0, 1, 0)
    camera.lookAt(0, 0, 0)
  })

  return (
    <>
      <instancedMesh ref={mesh} args={[geo, mat, built.shards.length]} />
      <lineSegments ref={line} geometry={lineGeo}>
        <lineBasicMaterial color="#f0c66a" transparent opacity={0} depthWrite={false} />
      </lineSegments>
    </>
  )
}

/** A thin field of stars far behind the cloud. */
function Stars() {
  const geo = useMemo(() => {
    const p: number[] = []
    let s = 7
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
    for (let i = 0; i < 900; i++) {
      const v = new THREE.Vector3(r(), r(), r()).normalize().multiplyScalar(80)
      p.push(v.x, v.y, v.z)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    return g
  }, [])
  return (
    <points geometry={geo}>
      <pointsMaterial color="#cfd6e6" size={1.4} sizeAttenuation={false} transparent opacity={0.7} />
    </points>
  )
}

export default function ShardScene(props: Props) {
  // The view (degrees) and the drag's pending turn, shared by the pointer handlers and the frame loop.
  const view = useMemo(() => ({ ...props.built.start, vy: 0, vp: 0 }), [props.built])
  const drag = useRef<{ x: number; y: number; id: number } | null>(null)
  if (import.meta.env.DEV) Object.assign(window, { __shards: { view, built: props.built } }) // (QA: steer to the answer)
  return (
    <div
      className="shards__stage"
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d || d.id !== e.pointerId) return
        // (a full screen's width turns the cloud about 200°; finer with Shift)
        const k = (200 / Math.max(320, innerWidth)) * (e.shiftKey ? 0.3 : 1)
        view.vy -= (e.clientX - d.x) * k
        view.vp += (e.clientY - d.y) * k
        d.x = e.clientX
        d.y = e.clientY
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Canvas dpr={[1, 1.75]} camera={{ fov: FOV, near: 0.1, far: 200, position: [0, 0, VIEW_DIST] }} gl={{ antialias: true }}>
        <color attach="background" args={['#05060a']} />
        <ambientLight intensity={0.45} />
        <directionalLight position={[6, 9, 4]} intensity={2.4} />
        <directionalLight position={[-5, -3, -6]} intensity={0.35} color="#7f8db0" />
        <Stars />
        <Cloud {...props} view={view} />
      </Canvas>
    </div>
  )
}
