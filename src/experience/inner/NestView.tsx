import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import { at, cast, glows, nestEdges, nodes } from './nest'
import { blockGeometry, buildNest, type Block } from './nestMesh'
import { R_IN, RHO_MAX } from './plan'
import { roverControl } from '../rover/roverControl'
import type { RoverPose } from '../rover/RoverVehicle'
import { skipWhenHidden } from './skipHidden'
import { StaticColliders } from './StaticColliders'
import { surfaced } from './surface'

/**
 * The nest, drawn (nest.ts, nestMesh.ts): its rock, and what is in it. Light comes from things that live in the
 * walls (glow pods), and there are stalactites, roots, crystals in the Crystal Cave, eggs in the Brood Gallery, a
 * black pool. Only what is near is drawn: rock hides the rest.
 */
const V = THREE.Vector3
const FAR = 100
const V1 = new V()
const HEART = at(RHO_MAX - 0.01, 0, -14)
const rockMaterial = () => {
  const m = surfaced(new THREE.MeshStandardMaterial({ color: 0x7d756c, roughness: 0.97, metalness: 0.02 }), 'rock', { glow: 0.35 })
  const base = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    base(sh, r)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aGlow; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow.rgb * 2.0;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
      // (dug by something: faint rings of working along the walls; damp, darker low down)
      .replace(
        '#include <roughnessmap_fragment>',
        `float gr = sin(dot(vSW, vec3(0.9, 1.3, 0.7)) * 2.1 + sin(dot(vSW, vec3(-0.5, 0.4, 0.8)) * 1.7) * 2.0);
diffuseColor.rgb *= 0.9 + 0.13 * gr * wall;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 0.98, 0.84), 0.5);
#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.45, 0.4 * smoothstep(0.55, 0.8, big) * wall);`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * (0.3 + 0.36 * uLit) * (0.75 + 0.25 * max(0.0, dot(sN, normalize(vSG))));')
  }
  m.customProgramCacheKey = () => 'hm-nest-1'
  return m
}

/** What is in it, as instances, a set for every stretch. */
function* decor() {
  const glow = new THREE.MeshLambertMaterial({ color: 0xffffff })
  glow.onBeforeCompile = (sh) => {
    // (lit from within: brighter where it is thin, its skin darker than its heart)
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'float pf = abs(dot(normalize(vNormal), normalize(vViewPosition)));\ntotalEmissiveRadiance += vColor.rgb * (0.16 + 0.95 * pow(pf, 2.2));\ndiffuseColor.rgb *= 0.25;')
  }
  glow.customProgramCacheKey = () => 'nest-pod'
  const stone = new THREE.MeshStandardMaterial({ color: 0x6f675f, roughness: 0.95 })
  const root = new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.9 })
  const crystal = new THREE.MeshStandardMaterial({ color: 0x9fb9c2, roughness: 0.1, metalness: 0.1, emissive: 0x183840, emissiveIntensity: 0.35, flatShading: true })
  const egg = new THREE.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.35, emissive: 0x6a4216, emissiveIntensity: 0.6 })
  const bulb = new THREE.SphereGeometry(1, 10, 7)
  const spike = new THREE.ConeGeometry(1, 1, 7, 3).translate(0, 0.5, 0)
  const strand = new THREE.CylinderGeometry(0.4, 1, 1, 5, 4).translate(0, 0.5, 0)
  const gem = new THREE.CylinderGeometry(0.55, 1, 1, 6, 1).translate(0, 0.5, 0)
  const ovum = new THREE.SphereGeometry(1, 12, 9).scale(0.7, 1, 0.7)
  type Put = { m: THREE.Matrix4; c?: THREE.Color }
  const cells: { group: THREE.Group; centre: THREE.Vector3; r: number; pods: { mesh: THREE.InstancedMesh; base: THREE.Color[] } | null }[] = []
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const Y = new V(0, 1, 0)
  const set = (p: THREE.Vector3, dir: THREE.Vector3, w: number, h: number): Put => ({
    m: new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()), new V(w, h, w)),
  })
  const cell = (centre: THREE.Vector3, r: number, sets: [THREE.BufferGeometry, THREE.Material, Put[]][]) => {
    const group = new THREE.Group()
    let pods: (typeof cells)[number]['pods'] = null
    for (const [g, m, list] of sets) {
      if (!list.length) continue
      const im = new THREE.InstancedMesh(g, m, list.length)
      list.forEach((x, i) => {
        im.setMatrixAt(i, x.m)
        if (x.c) im.setColorAt(i, x.c)
      })
      im.computeBoundingSphere()
      if (m === glow) pods = { mesh: im, base: list.map((x) => x.c!) }
      group.add(im)
    }
    group.visible = false
    cells.push({ group: skipWhenHidden(group), centre, r, pods })
  }
  const jitter = (v: THREE.Vector3, k: number) => v.clone().add(new V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(k)).normalize()
  const podsAt = (list: Put[], g: ReturnType<typeof glows>[number]) => {
    const n = 5 + Math.floor(rnd() * 5)
    const t = new V().crossVectors(g.n, jitter(Y, 1)).normalize(),
      u = new V().crossVectors(g.n, t)
    for (let i = 0; i < n; i++) {
      const s = 0.1 + rnd() * 0.22
      const p = g.wall.clone().addScaledVector(t, (rnd() - 0.5) * 1.6).addScaledVector(u, (rnd() - 0.5) * 1.6).addScaledVector(g.n, 0.05 + rnd() * 0.25)
      const b = 0.75 + rnd() * 0.7
      list.push({ ...set(p, g.n, s, s * (1 + rnd())), c: new THREE.Color(g.c[0] * b, g.c[1] * b, g.c[2] * b) })
    }
  }
  const G = glows()
  for (const e of nestEdges())
    for (let a = 0; a < e.pts.length - 1; a += 16) {
      yield
      const part = e.pts.slice(a, a + 16)
      const mid = part[Math.floor(part.length / 2)].p
      const spikes: Put[] = [],
        roots: Put[] = [],
        pods: Put[] = []
      for (let i = 1; i < part.length - 1; i++) {
        const P = part[i]
        const side = new V().crossVectors(P.up, part[i + 1].p.clone().sub(P.p)).normalize()
        for (let j = 0; j < 2; j++) {
          const r = rnd()
          const dir = P.up.clone().addScaledVector(side, (rnd() - 0.5) * 1.7).normalize()
          if (r < 0.5) {
            const h = cast(P.p.clone().addScaledVector(P.up, 2), dir, 16)
            if (!h) continue
            const len = Math.min(0.5 + rnd() * 1.9, h.d * 0.28)
            if (r < 0.36) spikes.push(set(h.p.addScaledVector(dir, 0.25), jitter(P.up.clone().negate(), 0.15), 0.12 + rnd() * 0.22, len))
            else for (let q = 0; q < 3; q++) roots.push(set(h.p.clone().addScaledVector(side, (rnd() - 0.5) * 0.9), jitter(P.up.clone().negate(), 0.35), 0.02 + rnd() * 0.035, len * (0.7 + rnd() * 0.8)))
          } else if (r < 0.62) {
            // a stump at the wall's foot
            const s = rnd() < 0.5 ? -1 : 1
            const h = cast(P.p.clone().addScaledVector(P.up, 0.7), side.clone().multiplyScalar(s), 12)
            if (h && h.d > 4.2) spikes.push(set(h.p.addScaledVector(side, -s * 0.4).addScaledVector(P.up, -1), jitter(P.up, 0.2), 0.3 + rnd() * 0.35, 1 + rnd() * 1.4))
          }
        }
      }
      for (const g of G) if (!g.node && part.some((P) => P.p.distanceToSquared(g.p) < 60) && mid.distanceTo(g.p) < 24) podsAt(pods, g)
      cell(mid, 24, [
        [spike, stone, spikes],
        [strand, root, roots],
        [bulb, glow, pods],
      ])
    }
  for (const nd of nodes) {
    yield
    const c0 = at(nd.rho, nd.th)
    const up = c0.clone().sub(CENTRE).normalize()
    const x = new V().crossVectors(up, Math.abs(up.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0)).normalize()
    const z = new V().crossVectors(up, x)
    const spikes: Put[] = [],
      gems: Put[] = [],
      eggs: Put[] = [],
      pods: Put[] = []
    for (const g of G) if (g.node === nd.id) podsAt(pods, g)
    const around = (a: number) => x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a))
    if (nd.kind !== 'plaza' && nd.kind !== 'mouth')
      for (let i = 0; i < nd.r * 2; i++) {
        const o = around(rnd() * 6.28)
        const h = cast(c0.clone().addScaledVector(o, rnd() * nd.r * 0.7).addScaledVector(up, 3), up, nd.h + 8)
        if (h) spikes.push(set(h.p.addScaledVector(up, 0.3), jitter(up.clone().negate(), 0.1), 0.2 + rnd() * 0.5, Math.min(h.d * 0.35, 0.8 + rnd() * 3.2)))
      }
    // what stands against its walls
    const wallSpots = (n: number, fn: (p: THREE.Vector3, o: THREE.Vector3) => void) => {
      for (let i = 0; i < n; i++) {
        const o = around((i / n) * 6.28 + rnd() * 0.3)
        const h = cast(c0.clone().addScaledVector(up, 0.8), o, nd.r + 6)
        // (not across the mouths of its tunnels)
        if (h && h.d < nd.r * 1.12) fn(h.p.addScaledVector(up, -1), o)
      }
    }
    if (nd.id === 'forest')
      wallSpots(34, (p, o) => {
        for (let q = 0; q < 4; q++) gems.push(set(p.clone().addScaledVector(o, -0.3 - rnd() * 1.5), jitter(up.clone().addScaledVector(o, -0.25), 0.7), 0.16 + rnd() * 0.42, 1.2 + rnd() * 5.5))
      })
    if (nd.id === 'brood' || nd.id === 'larder' || nd.id === 'fallen')
      wallSpots(nd.id === 'brood' ? 30 : 12, (p, o) => {
        for (let q = 0; q < 5; q++) {
          const s = 0.3 + rnd() * 0.45
          eggs.push(set(p.clone().addScaledVector(o, -0.2 - rnd() * 1.4).addScaledVector(up, 0.35 + (q > 2 ? 0.6 : 0)), jitter(up, 0.5), s, s * 1.25))
        }
      })
    if (nd.id === 'observatory' || nd.kind === 'heart') wallSpots(16, (p, o) => spikes.push(set(p.addScaledVector(o, -0.8), jitter(up, 0.25), 0.6 + rnd() * 0.7, 2 + rnd() * 5)))
    cell(c0.clone().addScaledVector(up, nd.kind === 'plaza' ? 16 : 4), nd.r + (nd.kind === 'plaza' ? 20 : 4), [
      [spike, stone, spikes],
      [gem, crystal, gems],
      [ovum, egg, eggs],
      [bulb, glow, pods],
    ])
  }
  // the pool in the Black Pool's cave: still, black, level, just over its floor
  const lake = nodes.find((n) => n.id === 'lake')!
  const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x04070a, roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.93 }))
  const lc = at(lake.rho, lake.th)
  const lu = lc.clone().sub(CENTRE).normalize()
  pool.position.copy(lc).addScaledVector(lu, 0.22)
  pool.quaternion.setFromUnitVectors(new V(0, 0, 1), lu)
  cells.find((c) => c.centre.distanceTo(lc) < 6)?.group.add(pool)
  return { cells, mats: [glow, stone, root, crystal, egg, pool.material], geos: [bulb, spike, strand, gem, ovum, pool.geometry] }
}

type Decor = ReturnType<typeof decor> extends Generator<unknown, infer T> ? T : never
export function Nest({ onReady, pose }: { onReady: () => void; pose: React.RefObject<RoverPose> }) {
  const mat = useMemo(rockMaterial, [])
  const [root] = useState(() => new THREE.Group())
  const [floors, setFloors] = useState<{ pos: Float32Array; idx: Uint32Array }[]>(NO_FLOORS)
  const lost = useRef({ at: 0, t: 0 })
  const tris = useRef<{ pos: Float32Array; idx: Uint32Array }[]>([])
  const st = useRef({ blocks: [] as { m: THREE.Mesh; c: THREE.Vector3 }[], queue: [] as Block[], got: false, done: false, dec: null as Decor | null, gen: null as ReturnType<typeof decor> | null })
  useEffect(() => {
    const s = st.current
    if (import.meta.env.DEV) (window as unknown as { __nest?: unknown }).__nest = { edges: nestEdges, nodes, st: s }
    let gen: Generator<Block | null> | null = null
    let timer = 0
    const w = new Worker(new URL('./nest.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<Block | null>) => {
      if (e.data) s.queue.push(e.data)
      else {
        s.got = true
        w.terminate()
      }
    }
    // (no worker to be had: here, a few milliseconds at a time)
    w.onerror = () => {
      if (s.got || gen) return
      s.queue.length = 0
      gen = buildNest()
      const run = () => {
        const t0 = performance.now()
        while (performance.now() - t0 < 5) {
          const n = gen!.next()
          if (n.done) return void (s.got = true)
          if (n.value) s.queue.push(n.value)
        }
        timer = window.setTimeout(run, 8)
      }
      run()
    }
    w.postMessage(1)
    return () => {
      w.terminate()
      clearTimeout(timer)
      for (const b of s.blocks) {
        root.remove(b.m)
        b.m.geometry.dispose()
      }
      s.blocks.length = s.queue.length = 0
      s.got = s.done = false
      tris.current = []
    }
  }, [root])
  useFrame(({ camera, clock }) => {
    const s = st.current
    if (!s.done) {
      for (let i = 0; i < 6 && s.queue.length; i++) {
        const b = s.queue.shift()!
        const m = new THREE.Mesh(blockGeometry(b), mat)
        m.receiveShadow = true
        m.matrixAutoUpdate = false
        m.visible = false
        root.add(m)
        s.blocks.push({ m, c: new V(...b.centre) })
        tris.current.push({ pos: b.pos, idx: Uint32Array.from({ length: b.pos.length / 3 }, (_, k) => k) })
      }
      if (!s.got || s.queue.length) return
      if (!s.dec) {
        s.gen ??= decor()
        const t0 = performance.now()
        while (performance.now() - t0 < 4) {
          const n = s.gen.next()
          if (n.done) {
            s.dec = n.value
            break
          }
        }
        if (!s.dec) return
      }
      s.done = true
      for (const c of s.dec.cells) root.add(c.group)
      setFloors(tris.current)
      onReady()
      return
    }
    const on = cinema.inner > 0
    // (never left in the rock: out of every tunnel, cavern and room for two seconds, it is set down in the nearest tunnel)
    if (on && cinema.innerOpen > 0.98 && pose.current.ready && clock.elapsedTime - lost.current.at > 0.5) {
      const dt = clock.elapsedTime - lost.current.at
      lost.current.at = clock.elapsedTime
      const P = pose.current.position
      lost.current.t = P.distanceTo(CENTRE) < R_IN - 12 && P.distanceTo(HEART) > 60 ? lost.current.t + Math.min(dt, 1) : 0
      if (lost.current.t > 2) {
        lost.current.t = 0
        let best: { p: THREE.Vector3; up: THREE.Vector3; next: THREE.Vector3 } | null = null,
          bd = Infinity
        for (const e of nestEdges())
          for (let i = 4; i < e.pts.length - 4; i++) {
            const q = -e.pts[i].up.dot(V1.copy(P).sub(CENTRE).normalize())
            if (q < bd) {
              bd = q
              best = { p: e.pts[i].p, up: e.pts[i].up, next: e.pts[i + 1].p }
            }
          }
        if (best) {
          const f = best.next.clone().sub(best.p)
          f.addScaledVector(best.up, -f.dot(best.up)).normalize()
          roverControl.teleport?.(best.p.clone().addScaledVector(best.up, 1.4), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, best.up, new V().crossVectors(f, best.up))))
        }
      }
    }
    for (const b of s.blocks) b.m.visible = on && b.c.distanceTo(camera.position) < FAR
    if (!s.dec) return
    const t = clock.elapsedTime
    for (const [i, c] of s.dec.cells.entries()) {
      const d = c.centre.distanceTo(camera.position) - c.r
      c.group.visible = on && d < 46
      // (they breathe, slowly; all of a cluster together)
      if (c.group.visible && c.pods && d < 20) {
        const k = 0.78 + 0.22 * Math.sin(t * 0.9 + i * 1.7) + 0.08 * Math.sin(t * 2.3 + i)
        const a = c.pods.mesh.instanceColor!
        c.pods.base.forEach((b, j) => a.setXYZ(j, b.r * k, b.g * k, b.b * k))
        a.needsUpdate = true
      }
    }
  })
  return (
    <>
      <primitive object={root} />
      <StaticColliders hulls={NO_HULLS} floors={floors} />
    </>
  )
}
const NO_HULLS: Float32Array[] = []
const NO_FLOORS: { pos: Float32Array; idx: Uint32Array }[] = []
