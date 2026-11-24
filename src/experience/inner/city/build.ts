import * as THREE from 'three'
import { CENTRE } from '../../world/planet'
import { R_CEIL, R_IN, ROADS, SKYHOOKS, LANDMARKS } from '../plan'
import { fieldSpots } from '../fieldSpots'
import {
  arc,
  beam,
  boulder,
  Bucket,
  chartFrame,
  chartP,
  clear,
  hullOf,
  mulberry,
  Quads,
  reserve,
  resetReservations,
  rockCyl,
  rod,
  vnoise,
  type CityMats,
  type MatKey,
  type Part,
} from './cityKit'
import { tower } from './tower'

/**
 * The city (inner/plan.ts: the Central Megacity, the skyhooks, the maglev and its dead hub, the skywalks,
 * the Suspended City, the Ancient Observatory and the Fallen Civilisation), built once at load into groups
 * of merged meshes (one per material), each group culled by its distance from the camera.
 */
export type CityGroup = {
  name: string
  root: THREE.Group
  centre: THREE.Vector3
  radius: number
  updates: ((t: number, dt: number, near: boolean) => void)[]
}
export const TRACK_RHO = 85 // the maglev ring (inside the Middle Ring road, clear of its verge)
export const TRACK_LIFT = 8 // the guideway's top
const CEIL = R_CEIL - R_IN // the ceiling's height over the ground (≈ 47)

const M4 = () => new THREE.Matrix4()
const upAt = (p: THREE.Vector3) => p.clone().sub(CENTRE).normalize()
/** The frame on the sphere under frame F's local (x, z), `lift` over the ground, yawed by `yaw`. */
function subFrame(F: THREE.Matrix4, x: number, z: number, lift: number, yaw = 0) {
  const o = new THREE.Vector3().setFromMatrixPosition(F)
  const fx = new THREE.Vector3(),
    fy = new THREE.Vector3(),
    fz = new THREE.Vector3()
  F.extractBasis(fx, fy, fz)
  const p = o.clone().addScaledVector(fx, x).addScaledVector(fz, z)
  const up = upAt(p)
  const zz = fz.clone().addScaledVector(up, -fz.dot(up)).normalize()
  const xx = new THREE.Vector3().crossVectors(up, zz).normalize()
  const m = new THREE.Matrix4().makeBasis(xx, up, zz)
  if (yaw) m.multiply(new THREE.Matrix4().makeRotationY(yaw))
  m.setPosition(up.multiplyScalar(R_IN + lift).add(CENTRE))
  return m
}

export function buildCity(mats: CityMats) {
  resetReservations()
  for (const f of fieldSpots().all) reserve(f.rho, f.th, f.r) // (what stands in the open: no tower on it)
  const rnd = mulberry(90210)
  const groups: CityGroup[] = []
  const buckets = new Map<string, Bucket>()
  const hulls: Float32Array[] = []
  const geos: THREE.BufferGeometry[] = []
  let tris = 0
  const group = (name: string, centre: THREE.Vector3, radius: number) => {
    let g = groups.find((x) => x.name === name)
    if (!g) {
      g = { name, root: new THREE.Group(), centre, radius, updates: [] }
      groups.push(g)
      buckets.set(name, new Bucket())
    }
    return g
  }
  const B = (name: string) => buckets.get(name)!
  const sectorOf = (theta: number) => {
    const s = Math.floor((((theta % 360) + 360) % 360) / 30)
    const name = 'sector' + s
    group(name, chartP(66, s * 30 + 15, 12), 52)
    return name
  }
  const addParts = (name: string, parts: Part[], m: THREE.Matrix4) => {
    for (const [g, k] of parts) B(name).add(g, k, m)
  }
  /** A moving part: its own merged meshes under an object whose matrix the update sets. */
  const mover = (name: string, parts: Part[]) => {
    const b = new Bucket()
    for (const [g, k] of parts) b.add(g, k)
    tris += b.tris
    const o = new THREE.Group()
    o.matrixAutoUpdate = false
    geos.push(...b.build(mats, o))
    group(name, new THREE.Vector3(), 0).root.add(o)
    return o
  }
  const place = (o: THREE.Object3D, m: THREE.Matrix4) => {
    o.matrix.copy(m)
    o.matrixWorldNeedsUpdate = true
  }

  // ═══ 1. Structural pillars: ground to ceiling, lunar rock banded with metal ═══
  const pillarAt: [number, number][] = []
  for (const want of [98, 124, 266, 286, 44]) {
    let found: [number, number] | null = null
    for (let d = 0; d <= 8 && !found; d++)
      for (const s of [1, -1]) {
        const th = want + s * d
        if (!found && clear(72, th, 12)) found = [72, th]
      }
    if (found) {
      pillarAt.push(found)
      reserve(found[0], found[1], 12)
    }
  }
  {
    const prof: [number, number][] = [
      [-2, 12.5],
      [0, 11.5],
      [3, 8.6],
      [7, 6.6],
      [13, 5.7],
      [23, 5.1],
      [33, 5.6],
      [39, 6.6],
      [43, 8.8],
      [CEIL, 12.5],
      [CEIL + 2.5, 15],
    ]
    const radAt = (y: number) => {
      for (let i = 0; i < prof.length - 1; i++)
        if (y <= prof[i + 1][0]) {
          const u = (y - prof[i][0]) / (prof[i + 1][0] - prof[i][0])
          return prof[i][1] + (prof[i + 1][1] - prof[i][1]) * u
        }
      return prof[prof.length - 1][1]
    }
    for (const [i, [rho, th]] of pillarAt.entries()) {
      const F = chartFrame(rho, th)
      const name = sectorOf(th)
      const pts: THREE.Vector2[] = []
      for (let y = -2; y <= CEIL + 2.5; y += 1.5) pts.push(new THREE.Vector2(radAt(y), y))
      const g = new THREE.LatheGeometry(pts, 18)
      const p = g.getAttribute('position') as THREE.BufferAttribute
      for (let v = 0; v < p.count; v++) {
        const x = p.getX(v),
          y = p.getY(v),
          z = p.getZ(v)
        const n = vnoise(x * 0.25 + i * 7, y * 0.18, z * 0.25) * 0.7 + vnoise(x * 0.9, y * 0.9 + i, z * 0.9) * 0.3
        const f = 1 + 0.16 * (n - 0.5) + 0.04 * Math.sin(Math.atan2(z, x) * 9 + y * 0.05)
        p.setXYZ(v, x * f, y, z * f)
      }
      g.computeVertexNormals()
      B(name).add(g, 'stone', F)
      // metal banding: wide worn collars, dark rings either side, inspection lamps
      for (const y of [11, 19, 27, 35]) {
        const r = radAt(y) * 1.1 + 0.25
        const band = new THREE.CylinderGeometry(r, r, 1.6, 24, 1, true)
        band.translate(0, y, 0)
        B(name).add(band, 'worn', F)
        for (const dy of [-1.0, 1.0]) {
          const t = new THREE.TorusGeometry(r + 0.05, 0.18, 4, 24)
          t.rotateX(Math.PI / 2)
          t.translate(0, y + dy, 0)
          B(name).add(t, 'dark', F)
        }
        for (let k = 0; k < 4; k++) {
          const l = new THREE.BoxGeometry(0.35, 0.25, 0.35)
          const a = (k / 4) * Math.PI * 2 + y
          l.translate(Math.sin(a) * (r + 0.25), y + 1.35, Math.cos(a) * (r + 0.25))
          B(name).add(l, y === 19 ? 'cyan' : 'cyanDim', F)
        }
      }
      // gold-foiled service boxes at the foot
      for (let k = 0; k < 3; k++) {
        const a = k * 2.1 + i
        const bx = new THREE.BoxGeometry(2.2, 3, 1.4)
        bx.translate(0, 3.5 + k * 2.5, 0)
        bx.rotateY(a)
        bx.translate(Math.sin(a) * 8.0, 0, Math.cos(a) * 8.0)
        B(name).add(bx, k === 1 ? 'gold' : 'dark', F)
      }
      hulls.push(hullOf(new THREE.CylinderGeometry(11.2, 12.8, 9, 12).translate(0, 2.5, 0), F))
    }
  }

  // ═══ 2. The Skyhooks: six pillars to the ceiling, an elevator car on each ═══
  for (const [rho, th] of SKYHOOKS) reserve(rho, th, 5)
  SKYHOOKS.forEach(([rho, th], i) => {
    const name = sectorOf(th)
    const F = chartFrame(rho, th)
    const b = B(name)
    const H = CEIL + 1.5
    b.add(new THREE.CylinderGeometry(1.8, 1.8, H + 1, 14, 1, true).translate(0, H / 2 - 0.5, 0), 'hull', F)
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4
      b.add(new THREE.BoxGeometry(0.4, H, 0.4).translate(Math.sin(a) * 2.0, H / 2, Math.cos(a) * 2.0), 'worn', F)
    }
    // the car's guide rails (inner side, +z)
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.2, H, 0.3).translate(s * 1.0, H / 2, 2.0), 'dark', F)
    for (let y = 6; y < H - 2; y += 6.5) {
      const t = new THREE.TorusGeometry(2.15, 0.2, 4, 16)
      t.rotateX(Math.PI / 2)
      t.translate(0, y, 0)
      b.add(t, 'dark', F)
      const l = new THREE.BoxGeometry(0.3, 0.3, 0.3)
      const a = y * 0.7
      l.translate(Math.sin(a) * 2.3, y + 0.5, Math.cos(a) * 2.3)
      b.add(l, (y | 0) % 13 === 6 ? 'cyan' : 'cyanDim', F)
    }
    // the foot: rock, a machine house; the ceiling anchor: rock
    b.add(rockCyl(4.6, 2.3, 5.5, 10, 3, 0.18, i * 11), 'stone', new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, -1.5, 0)))
    b.add(new THREE.BoxGeometry(3.2, 3.4, 2.6).translate(0, 1.7 + 2.5, -3.2), 'dark', F)
    b.add(new THREE.BoxGeometry(3.4, 0.4, 2.8).translate(0, 5.8, -3.2), 'gold', F)
    const anc = rockCyl(2.2, 6.5, 8, 10, 3, 0.2, i * 5 + 3)
    anc.translate(0, CEIL - 6.5, 0)
    b.add(anc, 'stone', F)
    hulls.push(hullOf(new THREE.CylinderGeometry(4.4, 4.8, 8, 10).translate(0, 2, 0), F))
    // the elevator car
    const car: Part[] = []
    car.push([new THREE.BoxGeometry(2.6, 3.2, 2.4).translate(0, 1.6, 0), 'hull'])
    car.push([new THREE.BoxGeometry(2.7, 0.35, 2.5).translate(0, 3.3, 0), 'dark'])
    car.push([new THREE.BoxGeometry(2.7, 0.3, 2.5).translate(0, -0.1, 0), 'gold'])
    car.push([new THREE.BoxGeometry(1.6, 0.9, 0.05).translate(0, 2.0, 1.22), i % 2 ? 'winCool' : 'winWarm'])
    car.push([new THREE.BoxGeometry(0.25, 0.25, 0.25).translate(0, 3.6, 0), 'cyan'])
    const o = mover(name, car)
    const ph = i * 37
    group(name, new THREE.Vector3(), 0).updates.push((t) => {
      const c = ((t + ph) % 110) / 110 // 0…1: up (40%), wait, down (40%), wait
      const s = c < 0.4 ? c / 0.4 : c < 0.5 ? 1 : c < 0.9 ? 1 - (c - 0.5) / 0.4 : 0
      const y = 2 + (CEIL - 8) * s * s * (3 - 2 * s)
      place(o, new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, y, 3.4)))
    })
  })

  // ═══ 3. The maglev: the ring, the spur to the hub, the hub, three cars ═══
  const carParts = (lit: number, lamp: MatKey) => {
    const p: Part[] = []
    const body = new THREE.CapsuleGeometry(1.55, 11, 4, 14)
    body.rotateX(Math.PI / 2)
    body.scale(1, 1.08, 1)
    body.translate(0, 1.9, 0)
    p.push([body, 'hull'])
    p.push([new THREE.BoxGeometry(3.18, 0.85, 10.4).translate(0, 2.25, 0), 'winDark'])
    p.push([new THREE.BoxGeometry(2.6, 0.55, 11).translate(0, 0.5, 0), 'gold'])
    for (const z of [-4.5, 0, 4.5]) p.push([new THREE.BoxGeometry(2.2, 0.45, 1.8).translate(0, 0.12, z), 'dark'])
    const q = new Quads()
    for (const s of [-1, 1])
      for (let z = -4.6; z <= 4.6; z += 1.3) if (rnd() < lit) q.add(s > 0 ? 'winCool' : 'winWarm', s * 1.6, 2.25, z, s, 0, 0.9, 0.62)
    for (const [g, k] of q.geometries()) p.push([g, k])
    for (const z of [-7.0, 7.0]) p.push([new THREE.BoxGeometry(0.9, 0.3, 0.2).translate(0, 1.5, z), lamp])
    p.push([new THREE.BoxGeometry(0.5, 0.25, 6).translate(0, 3.6, 0), 'dark'])
    return p
  }
  const guide = (name: string, a: THREE.Vector3, b: THREE.Vector3) => {
    const up = upAt(a.clone().lerp(b, 0.5))
    const d = (h: number) => [a.clone().addScaledVector(up, h), b.clone().addScaledVector(up, h)] as const
    const [a0, b0] = d(-0.7)
    B(name).add(beam(a0, b0, 2.8, 1.4, up), 'hull')
    const [a1, b1] = d(0)
    B(name).add(beam(a1, b1, 1.0, 0.3, up), 'dark')
    const [a2, b2] = d(-1.75)
    B(name).add(beam(a2, b2, 1.4, 0.5, up), 'dark')
  }
  const pylon = (name: string, F: THREE.Matrix4, seed: number) => {
    const b = B(name)
    b.add(new THREE.CylinderGeometry(0.5, 0.68, TRACK_LIFT - 1.2, 8).translate(0, (TRACK_LIFT - 1.2) / 2 - 0.4, 0), 'metal', F)
    b.add(new THREE.BoxGeometry(1.4, 0.7, 3.4).translate(0, TRACK_LIFT - 2.2, 0), 'dark', F)
    b.add(rockCyl(0.95, 0.7, 1.4, 8, 2, 0.15, seed), 'stone', new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, -0.6, 0)))
    hulls.push(hullOf(new THREE.CylinderGeometry(0.8, 0.9, TRACK_LIFT - 1, 8).translate(0, (TRACK_LIFT - 1) / 2 - 0.5, 0), F))
  }
  // the ring
  for (let th = 0; th < 360; th += 1.5) guide(sectorOf(th + 0.75), chartP(TRACK_RHO, th, TRACK_LIFT), chartP(TRACK_RHO, th + 1.5, TRACK_LIFT))
  for (let th = 4.5; th < 360; th += 9) if (clear(TRACK_RHO, th, 0.95)) pylon(sectorOf(th), chartFrame(TRACK_RHO, th, 0, Math.PI / 2), th)
  for (let th = 0; th < 360; th += 1.5) reserve(TRACK_RHO, th, 2.6)
  // the hub: rho 26.5…41.5 on bearing 180 (clear of the Throat's landing), a ribbed vault over two platforms
  const HUB = { rho: 34, th: 180 }
  const hubG = group('hub', chartP(HUB.rho, HUB.th, 6), 20)
  {
    const F = chartFrame(HUB.rho, HUB.th)
    const b = B('hub')
    const top = TRACK_LIFT + 0.6
    b.add(new THREE.BoxGeometry(2.8, 1.4, 15).translate(0, TRACK_LIFT - 0.7, 0), 'hull', F)
    b.add(new THREE.BoxGeometry(1.0, 0.3, 15).translate(0, TRACK_LIFT, 0), 'dark', F)
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(3.0, 0.55, 15).translate(s * 3.3, top - 0.28, 0), 'metal', F)
      b.add(new THREE.BoxGeometry(0.25, 0.08, 15).translate(s * 1.95, top + 0.01, 0), 'gold', F)
      b.add(new THREE.BoxGeometry(0.1, 1.1, 15).translate(s * 4.75, top + 0.55, 0), 'dark', F)
      b.add(new THREE.BoxGeometry(2.4, 1.0, 14).translate(s * 3.3, top - 1.1, 0), 'dark', F)
      for (const z of [-5.5, 5.5]) {
        const P = new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(s * 3.6, 0, z))
        b.add(new THREE.CylinderGeometry(0.55, 0.7, top - 0.4, 8).translate(0, (top - 0.4) / 2 - 0.4, 0), 'metal', P)
        b.add(rockCyl(1.1, 0.75, 1.5, 8, 2, 0.15, z + s), 'stone', new THREE.Matrix4().multiplyMatrices(P, M4().makeTranslation(0, -0.6, 0)))
        hulls.push(hullOf(new THREE.CylinderGeometry(0.85, 0.95, top, 8).translate(0, top / 2 - 0.5, 0), P))
      }
    }
    // the vault: seven worn ribs, plated bays between, two bays stripped to the ribs
    for (let i = 0; i < 7; i++) {
      const z = -7 + (i * 14) / 6
      const rib = new THREE.TorusGeometry(5.7, 0.24, 5, 20, Math.PI)
      rib.translate(0, top, z)
      b.add(rib, 'worn', F)
      if (i < 6 && i !== 2 && i !== 4) {
        const L = 14 / 6
        const arcG = (r: number) => {
          const c = new THREE.CylinderGeometry(r, r, L, 16, 1, true, Math.PI / 2 + 0.28, Math.PI - 0.56)
          c.rotateX(Math.PI / 2)
          c.translate(0, top, z + L / 2)
          return c
        }
        b.add(arcG(5.75), 'hull', F)
        const inner = arcG(5.62)
        inner.applyMatrix4(M4().makeScale(-1, 1, 1))
        inner.deleteAttribute('normal')
        inner.computeVertexNormals()
        b.add(inner, 'metal', F)
      }
      // a dead lamp hung under each rib
      b.add(new THREE.BoxGeometry(0.6, 0.18, 0.6).translate(0, top + 4.9, z), i === 3 ? 'cyanDim' : 'dark', F)
    }
    // the stair core down to the plaza, with a short bridge to the platform
    const core = new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(7.8, 0, 3))
    b.add(new THREE.BoxGeometry(3.4, top + 2.5, 3.4).translate(0, (top + 2.5) / 2 - 0.5, 0), 'hull', core)
    b.add(new THREE.BoxGeometry(3.6, 0.5, 3.6).translate(0, top + 2.2, 0), 'dark', core)
    b.add(new THREE.BoxGeometry(2.0, 2.8, 0.2).translate(0, 1.4, 1.75), 'winDark', core)
    b.add(new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(0, 3.1, 1.8), 'winFaint', core)
    for (let y = 3.5; y < top; y += 1.6) b.add(new THREE.BoxGeometry(0.5, 0.9, 0.05).translate(1.72, y, 0).rotateY(0), 'winDark', core)
    hulls.push(hullOf(new THREE.BoxGeometry(3.6, top + 2, 3.6).translate(0, (top + 2) / 2 - 0.5, 0), core))
    b.add(new THREE.BoxGeometry(2.6, 0.4, 2.2).translate(5.6, top - 0.2, 3), 'metal', F)
    // the car, stopped mid-platform
    addParts('hub', carParts(0.0, 'cyanDim'), new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, TRACK_LIFT + 0.15, 0.4)))
    // one lamp of the vault still trying
    const fl = mover('hub', [[new THREE.BoxGeometry(0.62, 0.12, 0.62).translate(0, top + 4.85, -7 + (5 * 14) / 6), 'cyan']])
    place(fl, F)
    hubG.updates.push((t) => {
      const n = Math.sin(t * 13.1) + Math.sin(t * 7.3 + 1) + Math.sin(t * 0.9)
      fl.visible = n > 0.9 || (t % 9 < 0.12)
    })
    for (let z = -7; z <= 7; z += 2) reserve(HUB.rho + z, HUB.th, 8.5)
  }
  // the spur, from the hub out to the ring
  for (let r = HUB.rho + 7.5; r < TRACK_RHO - 1.4; r += 2) guide(sectorOf(HUB.th), chartP(r, HUB.th, TRACK_LIFT), chartP(Math.min(TRACK_RHO - 1.4, r + 2), HUB.th, TRACK_LIFT))
  for (const r of [60, 71, 81]) if (clear(r, HUB.th, 0.95)) pylon(sectorOf(HUB.th), chartFrame(r, HUB.th), r)
  for (let r = HUB.rho; r < TRACK_RHO; r += 2) reserve(r, HUB.th, 2.6)
  // a dead car on the ring, and the one that still moves now and then
  addParts(sectorOf(318), carParts(0.0, 'cyanDim'), chartFrame(TRACK_RHO, 318, TRACK_LIFT + 0.15, Math.PI / 2))
  {
    group('movers', chartP(66, 140, 10), 400)
    const o = mover('movers', carParts(0.28, 'cyan'))
    const pp = (n: number) => {
      const k = ((n % 16) + 16) % 16
      return k <= 8 ? k : 16 - k
    }
    groups.find((g) => g.name === 'movers')!.updates.push((t) => {
      const T = t + 96
      const n = Math.floor(T / 120),
        u = Math.min(1, (T % 120) / 26)
      const s = u * u * (3 - 2 * u)
      const th = 100 + 9 * (pp(n) + (pp(n + 1) - pp(n)) * s)
      place(o, chartFrame(TRACK_RHO, th, TRACK_LIFT + 0.15, Math.PI / 2))
    })
  }

  // ═══ 4. The skywalks: decks 14 m up on pylons, a terminal tower at each end ═══
  const WALK_LIFT = 14
  const towerSpots: { rho: number; th: number; R: number; H: number; F: THREE.Matrix4 }[] = []
  for (const r of ROADS) {
    if (r.kind !== 'walkway' || !r.path) continue
    const [[rho, t0], [, t1]] = r.path
    // terminals: as near the ends as is clear
    const ends: number[] = []
    for (const [te, dir] of [
      [t0, 1],
      [t1, -1],
    ] as const) {
      let at: number | null = null
      for (let d = 0; d < 14 && at === null; d += 1) if (clear(rho, te + dir * d, 4.4)) at = te + dir * d
      ends.push(at ?? te)
      if (at !== null) {
        const F = chartFrame(rho, at, 0, rnd() * 0.3)
        const tw = tower(rnd, 3.4, 22 + rnd() * 6, { style: 1, warm: 0.15 })
        addParts(sectorOf(at), tw.parts, F)
        hulls.push(hullOf(tw.hull, F))
        reserve(rho, at, 4.4)
        towerSpots.push({ rho, th: at, R: 3.4, H: 22, F })
      }
    }
    const [a0, a1] = ends
    const per = 1 / ((Math.sin(rho / R_IN) * R_IN * Math.PI) / 180) // degrees per metre
    for (let th = a0; th < a1 - 1e-6; th += 1) {
      const tb = Math.min(a1, th + 1)
      const name = sectorOf(th)
      const a = chartP(rho, th, WALK_LIFT),
        b = chartP(rho, tb, WALK_LIFT)
      const up = upAt(a)
      B(name).add(beam(a, b, 3.0, 0.45, up), 'hull')
      B(name).add(beam(a.clone().addScaledVector(up, -0.75), b.clone().addScaledVector(up, -0.75), 1.3, 1.0, up), 'dark')
      const side = b.clone().sub(a).cross(up).normalize()
      for (const s of [-1, 1]) {
        const ra = a.clone().addScaledVector(side, s * 1.42).addScaledVector(up, 1.1),
          rb = b.clone().addScaledVector(side, s * 1.42).addScaledVector(up, 1.1)
        B(name).add(beam(ra, rb, 0.08, 0.08, up), 'metal')
        B(name).add(rod(a.clone().addScaledVector(side, s * 1.42), ra, 0.04, 4), 'metal')
      }
      // lamp posts
      if (Math.round(th - a0) % 7 === 3) {
        const p0 = a.clone().addScaledVector(side, 1.3)
        const p1 = p0.clone().addScaledVector(up, 2.4)
        B(name).add(rod(p0, p1, 0.06, 5), 'dark')
        const lamp = new THREE.BoxGeometry(0.34, 0.2, 0.34)
        lamp.applyMatrix4(new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up)).setPosition(p1))
        B(name).add(lamp, rnd() < 0.55 ? 'cyan' : 'cyanDim')
      }
    }
    for (let th = a0 + 6 * per * 2; th < a1 - 4 * per; th += 13 * per) {
      if (!clear(rho, th, 1.2)) continue
      const name = sectorOf(th)
      const F = chartFrame(rho, th, 0, Math.PI / 2)
      B(name).add(new THREE.CylinderGeometry(0.45, 0.6, WALK_LIFT - 0.6, 8).translate(0, (WALK_LIFT - 0.6) / 2 - 0.5, 0), 'metal', F)
      B(name).add(new THREE.BoxGeometry(1.0, 0.8, 3.2).translate(0, WALK_LIFT - 1.6, 0), 'dark', F)
      B(name).add(rockCyl(1.1, 0.7, 1.6, 8, 2, 0.15, th), 'stone', new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, -0.7, 0)))
      hulls.push(hullOf(new THREE.CylinderGeometry(0.7, 0.9, 6, 8).translate(0, 2.5, 0), F))
    }
    for (let th = a0; th <= a1; th += 1) reserve(rho, th, 2.6)
  }

  // ═══ 5. The megacity's towers ═══
  const SUSP = { rho: 75, th: 200 }
  for (let tries = 0; tries < 5000 && towerSpots.length < 120; tries++) {
    const rho = 30 + rnd() * 55
    const th = rnd() * 360
    const R = rho < 45 ? 3 + rnd() * 1.7 : 3.4 + rnd() * rnd() * 5.2
    const rad = R * 1.4 + 1.2
    if (!clear(rho, th, rad)) continue
    if (towerSpots.some((s) => arc(rho, th, s.rho, s.th) < rad + s.R * 1.4 + 3.5)) continue
    let H = 13 + rnd() * 12 + (rho > 55 ? 8 + rnd() * 9 : 0) + R * 0.6
    H = Math.min(40, H)
    if (arc(rho, th, SUSP.rho, SUSP.th) < 40) H = Math.min(H, 22)
    const F = chartFrame(rho, th, 0, (rnd() - 0.5) * 0.5)
    const tw = tower(rnd, R, H, { portal: R > 5.2, warm: 0.1 + rnd() * 0.08, cool: 0.04 + rnd() * 0.05 })
    addParts(sectorOf(th), tw.parts, F)
    hulls.push(hullOf(tw.hull, F))
    towerSpots.push({ rho, th, R, H, F })
  }
  // slender spires in the gaps between them, and towers out between the chambers of the outer tiers
  for (const [r0, r1, want, rMin, rMax, hMax] of [
    [30, 89, 70, 1.7, 2.8, 36],
    [104, 211, 60, 2.2, 4.2, 26],
  ])
    for (let tries = 0, made = 0; tries < 6000 && made < want; tries++) {
      const rho = r0 + rnd() * (r1 - r0)
      const th = rnd() * 360
      const R = rMin + rnd() * (rMax - rMin)
      const rad = R * 1.3 + 0.8
      if (!clear(rho, th, rad)) continue
      // (not among the landmarks, nor in the biological district: that is the ecosystem's, inner/eco/)
      if (rho > 100 && th > 148 && th < 200) continue
      if (LANDMARKS.some((l) => l.r > 0 && l.rho > 100 && arc(rho, th, l.rho, l.theta) < l.r + rad + 4)) continue
      if (towerSpots.some((s) => arc(rho, th, s.rho, s.th) < rad + s.R * 1.35 + 1.4)) continue
      let H = Math.min(hMax, 11 + rnd() * rnd() * (hMax - 8) + R)
      if (arc(rho, th, SUSP.rho, SUSP.th) < 40) H = Math.min(H, 20)
      const F = chartFrame(rho, th, 0, (rnd() - 0.5) * 0.5)
      const tw = tower(rnd, R, H, { warm: 0.1 + rnd() * 0.1, cool: 0.04 + rnd() * 0.05 })
      addParts(sectorOf(th), tw.parts, F)
      hulls.push(hullOf(tw.hull, F))
      towerSpots.push({ rho, th, R, H, F })
      made++
    }
  // sky bridges between some neighbours
  {
    const bridged = new Set<number>()
    for (let i = 0; i < towerSpots.length; i++)
      for (let j = i + 1; j < towerSpots.length; j++) {
        const a = towerSpots[i],
          b = towerSpots[j]
        if (bridged.has(i) || bridged.has(j) || Math.min(a.H, b.H) < 19) continue
        const d = arc(a.rho, a.th, b.rho, b.th)
        if (d > 24 || rnd() < 0.35) continue
        const y = Math.min(a.H, b.H) * (0.45 + rnd() * 0.2)
        const pa = chartP(a.rho, a.th, y),
          pb = chartP(b.rho, b.th, y)
        // (nothing else in the way)
        let ok = true
        for (let k = 0; k < towerSpots.length && ok; k++) {
          if (k === i || k === j) continue
          const s = towerSpots[k]
          for (let u = 0.2; u <= 0.8; u += 0.1) {
            const p = pa.clone().lerp(pb, u)
            const q = chartP(s.rho, s.th, y)
            if (p.distanceTo(q) < s.R * 1.2 + 2) ok = false
          }
        }
        if (!ok) continue
        bridged.add(i)
        bridged.add(j)
        const name = sectorOf(a.th)
        const up = upAt(pa.clone().lerp(pb, 0.5))
        const dir = pb.clone().sub(pa).normalize()
        const s0 = pa.clone().addScaledVector(dir, a.R * 0.5),
          s1 = pb.clone().addScaledVector(dir, -b.R * 0.5)
        B(name).add(beam(s0, s1, 3.2, 3.0, up), 'hull')
        B(name).add(beam(s0.clone().addScaledVector(up, 0.25), s1.clone().addScaledVector(up, 0.25), 3.32, 1.0, up), 'winDark')
        B(name).add(beam(s0.clone().addScaledVector(up, -1.7), s1.clone().addScaledVector(up, -1.7), 2.0, 0.5, up), 'dark')
        B(name).add(beam(s0.clone().addScaledVector(up, 1.65), s1.clone().addScaledVector(up, 1.65), 3.5, 0.3, up), 'worn')
        // its ribs
        const n = Math.floor(s0.distanceTo(s1) / 3)
        for (let k = 1; k < n; k++) {
          const p = s0.clone().lerp(s1, k / n)
          B(name).add(beam(p.clone().addScaledVector(dir, -0.2), p.clone().addScaledVector(dir, 0.2), 3.5, 3.3, up), 'worn')
          if (rnd() < 0.25) B(name).add(beam(p.clone().addScaledVector(dir, 0.6).addScaledVector(up, 0.25), p.clone().addScaledVector(dir, 1.4).addScaledVector(up, 0.25), 3.36, 0.7, up), 'winWarm')
        }
      }
  }

  // ═══ 6. The Suspended City: towers hanging point-down from a plate slung under the ceiling ═══
  {
    const name = 'suspended'
    group(name, chartP(SUSP.rho, SUSP.th, 38), 40)
    const S = chartFrame(SUSP.rho, SUSP.th)
    const b = B(name)
    const sp = (x: number, z: number, lift: number) => new THREE.Vector3().setFromMatrixPosition(subFrame(S, x, z, lift))
    const PLATE = 40 // the plate's underside (lift)
    // the plate: rock on top, plated underneath, a ragged edge
    const RS = 7,
      TS = 40
    const edgeR = (a: number) => 25 * (0.86 + 0.28 * vnoise(Math.cos(a) * 1.7 + 5, Math.sin(a) * 1.7, 2))
    const mk = (top: boolean) => {
      const pos: number[] = [],
        idx: number[] = []
      for (let i = 0; i <= RS; i++)
        for (let j = 0; j < TS; j++) {
          const a = (j / TS) * Math.PI * 2
          const r = (i / RS) * edgeR(a)
          const x = Math.sin(a) * r,
            z = Math.cos(a) * r
          const lift = top ? PLATE + 2.2 + 2.5 * vnoise(x * 0.15, z * 0.15, 1) * (1 - (i / RS) ** 2) : PLATE - 0.6 * (1 - (i / RS) ** 2)
          pos.push(...sp(x, z, lift).toArray())
        }
      for (let i = 0; i < RS; i++)
        for (let j = 0; j < TS; j++) {
          const a0 = i * TS + j,
            a1 = i * TS + ((j + 1) % TS),
            c0 = a0 + TS,
            c1 = a1 + TS
          if (top) idx.push(a0, c0, a1, a1, c0, c1)
          else idx.push(a0, a1, c0, a1, c1, c0)
        }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      return g
    }
    b.add(mk(true), 'stone')
    b.add(mk(false), 'metal')
    {
      // the edge skirt
      const pos: number[] = [],
        idx: number[] = []
      for (let j = 0; j <= TS; j++) {
        const a = (j / TS) * Math.PI * 2
        const r = edgeR(a)
        pos.push(...sp(Math.sin(a) * r, Math.cos(a) * r, PLATE).toArray(), ...sp(Math.sin(a) * r * 1.02, Math.cos(a) * r * 1.02, PLATE + 2.3).toArray())
        if (j < TS) idx.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      b.add(g, 'worn')
    }
    // ribs under the plate: radial girders and two rings
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2
      const r1 = edgeR(a) * 0.95
      const p0 = sp(0, 0, PLATE - 0.9),
        p1 = sp(Math.sin(a) * r1, Math.cos(a) * r1, PLATE - 0.4)
      b.add(beam(p0, p1, 0.7, 1.0, upAt(p0)), 'dark')
    }
    for (const rr of [9, 17]) {
      for (let j = 0; j < 24; j++) {
        const a = (j / 24) * Math.PI * 2,
          a2 = ((j + 1) / 24) * Math.PI * 2
        const p0 = sp(Math.sin(a) * rr, Math.cos(a) * rr, PLATE - 0.7),
          p1 = sp(Math.sin(a2) * rr, Math.cos(a2) * rr, PLATE - 0.7)
        b.add(beam(p0, p1, 0.6, 0.8, upAt(p0)), 'dark')
      }
    }
    // the towers hanging from it
    const spots: [number, number, number][] = []
    for (let t = 0; t < 400 && spots.length < 15; t++) {
      const a = rnd() * Math.PI * 2,
        r = spots.length === 0 ? 0 : Math.sqrt(rnd()) * 20
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r
      const R = spots.length === 0 ? 4.6 : 2.4 + rnd() * 2.2
      if (spots.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr * 1.2 + R * 1.2 + 2.5)) continue
      if (r + R > edgeR(a) - 2) continue
      spots.push([x, z, R])
      const H = spots.length === 1 ? 11.5 : 5.5 + rnd() * 5.5 * (1 - r / 26) + 1.5
      const F = subFrame(S, x, z, PLATE + 0.6, rnd() * Math.PI).multiply(M4().makeRotationX(Math.PI))
      const tw = tower(rnd, R, H, { warm: 0.16, cool: 0.08 })
      tw.hull.dispose()
      addParts(name, tw.parts, F)
    }
    // windows set in the plate's underside, facing down
    for (let k = 0; k < 70; k++) {
      const a = rnd() * Math.PI * 2,
        r = Math.sqrt(rnd()) * 22
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r
      if (spots.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr * 1.3)) continue
      const F = subFrame(S, x, z, PLATE - 0.65 * (1 - (r / 25) ** 2) - 0.03, a)
      const lit = rnd()
      b.add(new THREE.BoxGeometry(1.1, 0.06, 1.6), lit < 0.22 ? 'winWarm' : lit < 0.32 ? 'winCool' : 'winDark', F)
    }
    // what holds it: cable bundles from its rim to anchors in the ceiling, and three trussed masts
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + 0.2
      const r0 = edgeR(a) * 0.88
      const p0 = sp(Math.sin(a) * r0, Math.cos(a) * r0, PLATE + 2)
      const p1 = sp(Math.sin(a) * (r0 + 9), Math.cos(a) * (r0 + 9), CEIL + 2)
      const side = p1.clone().sub(p0).cross(upAt(p0)).normalize()
      for (const s of [-0.35, 0, 0.35]) b.add(rod(p0.clone().addScaledVector(side, s), p1.clone().addScaledVector(side, s * 1.6), 0.16, 5), 'dark')
      // the clamp at the rim and the anchor boss in the rock overhead
      const cl = new THREE.CylinderGeometry(0.7, 0.9, 1.6, 8)
      cl.applyMatrix4(new THREE.Matrix4().makeBasis(side, upAt(p0), side.clone().cross(upAt(p0))).setPosition(p0))
      b.add(cl, 'gold')
      const boss = boulder(3.2, k * 3.1, 0.6)
      boss.applyMatrix4(subFrame(S, Math.sin(a) * (r0 + 9), Math.cos(a) * (r0 + 9), CEIL + 0.8))
      b.add(boss, 'stone')
    }
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.5
      const cx = Math.sin(a) * 11,
        cz = Math.cos(a) * 11
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => [sp(cx + u, cz + v, PLATE + 2), sp(cx + u * 1.6, cz + v * 1.6, CEIL + 1.5)])
      for (const [lo, hi] of corners) b.add(rod(lo, hi, 0.22, 5), 'worn')
      for (let c = 0; c < 4; c++) {
        const [lo, hi] = corners[c],
          [lo2, hi2] = corners[(c + 1) % 4]
        b.add(rod(lo, hi2, 0.08, 4), 'dark')
        b.add(rod(lo2, hi, 0.08, 4), 'dark')
      }
      const lamp = new THREE.BoxGeometry(0.4, 0.4, 0.4)
      lamp.applyMatrix4(subFrame(S, cx, cz, PLATE + 3.5))
      b.add(lamp, 'cyanDim')
    }
  }

  // ═══ 7. The Ancient Observatory ═══
  {
    const name = 'observatory'
    const og = group(name, chartP(188, 98, 10), 26)
    const F = chartFrame(188, 98)
    const b = B(name)
    const at = (x: number, z: number, yaw = 0, lift = 0) => subFrame(F, x, z, lift, yaw)
    // flagstones, many lost
    for (let x = -11; x <= 11; x += 2.5)
      for (let z = -11; z <= 11; z += 2.5) {
        if (Math.hypot(x, z) > 11.5 || rnd() < 0.22) continue
        const g = new THREE.BoxGeometry(2.3, 0.3, 2.3)
        g.rotateX((rnd() - 0.5) * 0.06)
        g.rotateZ((rnd() - 0.5) * 0.06)
        b.add(g, 'stone', at(x, z, (rnd() - 0.5) * 0.08, -0.05 - rnd() * 0.1))
      }
    // the cradle's ring of great blocks, broken open toward the plaza
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.42) continue // (the gap at +z)
      if (rnd() < 0.18) continue // (lost)
      const x = Math.sin(a) * 14,
        z = Math.cos(a) * 14
      const h = 2.2 + rnd() * 2.4
      const fallen = rnd() < 0.2
      const g = new THREE.BoxGeometry(4.2, h, 2.8)
      g.translate(0, h / 2 - 0.4, 0)
      if (fallen) g.rotateX(0.5 + rnd() * 0.4)
      const m = at(x, z, a + (rnd() - 0.5) * 0.1)
      b.add(g, 'stone', m)
      hulls.push(hullOf(new THREE.BoxGeometry(4.2, h, 2.8).translate(0, h / 2 - 0.4, 0).rotateX(fallen ? 0.7 : 0), m))
    }
    // the yoke's piers: one whole, one broken, its blocks in the dust beside it
    for (const s of [-1, 1]) {
      const m = at(s * 8.2, 0)
      const hp = s > 0 ? 15 : 10
      b.add(rockCyl(4.2, 3.2, 3.5, 8, 2, 0.08, s * 3), 'stone', m)
      const col = new THREE.BoxGeometry(3.4, hp, 5.0)
      col.translate(0, hp / 2, 0)
      b.add(col, 'stone', m)
      hulls.push(hullOf(new THREE.BoxGeometry(4.4, hp, 6).translate(0, hp / 2, 0), m))
      for (const yy of [4, 9]) if (yy < hp) b.add(new THREE.BoxGeometry(3.7, 0.6, 5.3).translate(0, yy, 0), 'worn', m)
      if (s > 0) {
        b.add(new THREE.BoxGeometry(4.0, 1.4, 5.6).translate(0, hp + 0.7, 0), 'stone', m)
        const bear = new THREE.CylinderGeometry(1.7, 1.7, 1.2, 14)
        bear.rotateZ(Math.PI / 2)
        bear.translate(-1.6, 12.5, 0)
        b.add(bear, 'dark', m)
      } else {
        const top = new THREE.BoxGeometry(3.4, 2.4, 5.0)
        top.translate(0, hp + 0.6, 0.8)
        top.rotateX(0.35)
        b.add(top, 'stone', m)
        // a prop of dark machinery jacked under the tube where the pier gave way
        b.add(new THREE.BoxGeometry(1.8, 12.5 - hp + 1.5, 1.8).translate(1.9, hp + (12.5 - hp) / 2, 0), 'dark', m)
        for (let k = 0; k < 4; k++) {
          const g = new THREE.BoxGeometry(2.4, 1.6, 2.2)
          const mm = at(-12.5 - k * 1.8, (rnd() - 0.5) * 6, rnd() * 3)
          g.rotateX(rnd())
          g.rotateZ(rnd())
          g.translate(0, 0.5, 0)
          b.add(g, 'stone', mm)
          hulls.push(hullOf(new THREE.BoxGeometry(2.4, 1.6, 2.2).translate(0, 0.5, 0), mm))
        }
      }
    }
    // the instrument: a tube 30 m long on its trunnions, tilted a little off the zenith
    const pivot = 12.5
    const tube: Part[] = []
    const add = (g: THREE.BufferGeometry, k: MatKey) => tube.push([g, k])
    const axle = new THREE.CylinderGeometry(0.9, 0.9, 13.2, 12)
    axle.rotateZ(Math.PI / 2)
    add(axle, 'dark')
    for (const s of [-1, 1]) {
      const hub = new THREE.CylinderGeometry(2.0, 2.0, 0.9, 16)
      hub.rotateZ(Math.PI / 2)
      hub.translate(s * 4.6, 0, 0)
      add(hub, 'worn')
    }
    const T: Part[] = []
    const addT = (g: THREE.BufferGeometry, k: MatKey) => T.push([g, k])
    addT(new THREE.CylinderGeometry(3.9, 3.9, 10, 20, 1).translate(0, -3, 0), 'worn')
    addT(new THREE.CylinderGeometry(3.97, 3.97, 3.6, 20, 1, true).translate(0, -4.5, 0), 'gold')
    addT(new THREE.CylinderGeometry(4.4, 4.0, 2.4, 20).translate(0, -9.2, 0), 'dark')
    for (let k = 0; k < 6; k++) addT(new THREE.BoxGeometry(1.0, 1.2, 1.4).translate(Math.sin(k) * 3.6, -10.6, Math.cos(k) * 3.6), 'dark')
    for (const y of [-7.6, -1.2, 1.9]) {
      const t = new THREE.TorusGeometry(4.0, 0.3, 5, 24)
      t.rotateX(Math.PI / 2)
      t.translate(0, y, 0)
      addT(t, 'dark')
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2,
        a2 = ((k + 1) / 8) * Math.PI * 2
      const lo = new THREE.Vector3(Math.sin(a) * 3.6, 2, Math.cos(a) * 3.6)
      addT(rod(lo, new THREE.Vector3(Math.sin(a2) * 3.2, 17.5, Math.cos(a2) * 3.2), 0.16, 5), 'metal')
      addT(rod(new THREE.Vector3(Math.sin(a2) * 3.6, 2, Math.cos(a2) * 3.6), new THREE.Vector3(Math.sin(a) * 3.2, 17.5, Math.cos(a) * 3.2), 0.16, 5), 'metal')
    }
    addT(new THREE.CylinderGeometry(3.45, 3.45, 3.2, 20, 1, true).translate(0, 19.1, 0), 'worn')
    {
      const t = new THREE.TorusGeometry(3.45, 0.28, 5, 24)
      t.rotateX(Math.PI / 2)
      t.translate(0, 20.7, 0)
      addT(t, 'dark')
      for (let k = 0; k < 4; k++) addT(new THREE.BoxGeometry(6.6, 0.12, 0.12).rotateY((k * Math.PI) / 4).translate(0, 19.5, 0), 'dark')
      addT(new THREE.CylinderGeometry(0.9, 0.9, 2.4, 10).translate(0, 19.0, 0), 'gold')
      addT(new THREE.BoxGeometry(0.3, 0.3, 0.3).translate(3.5, 21.0, 0), 'cyan')
    }
    for (const [g, k] of T) add(g.rotateX(-0.32), k)
    const o = mover(name, tube)
    og.updates.push((t) => {
      const yaw = 0.06 * Math.sin(t / 47)
      place(o, new THREE.Matrix4().multiplyMatrices(F, M4().makeTranslation(0, pivot, 0)).multiply(M4().makeRotationY(yaw)))
    })
    // a lamp on the whole pier, burning dim
    b.add(new THREE.BoxGeometry(0.4, 0.4, 0.3).translate(0, 7, 2.6), 'amberDim', at(8.2, 0))
    // stones in the dust around
    for (let k = 0; k < 16; k++) {
      const a = rnd() * Math.PI * 2,
        r = 16 + rnd() * 8
      const sz = 0.6 + rnd() * 1.6
      const m = at(Math.sin(a) * r, Math.cos(a) * r, rnd() * 3, sz * 0.2)
      b.add(boulder(sz, k), 'stone', m)
      if (sz > 1.2) hulls.push(hullOf(new THREE.IcosahedronGeometry(sz * 0.8, 0), m))
    }
  }

  // ═══ 8. The Fallen Civilisation ═══
  {
    const name = 'fallen'
    const fg = group(name, chartP(188, 215, 6), 30)
    const F = chartFrame(188, 215)
    const b = B(name)
    const at = (x: number, z: number, yaw = 0, lift = 0) => subFrame(F, x, z, lift, yaw)
    // the road (along z), split open across the middle: the far side sunk and turned
    for (let z = 24; z > -24; z -= 3) {
      if (z < -1.5 && z > -5) continue
      const far = z < 0
      const g = new THREE.BoxGeometry(9.5, 0.3, 3.05)
      if (far) {
        g.rotateZ(0.045)
        g.rotateX(z > -9 ? -0.06 : 0)
      }
      b.add(g, rnd() < 0.15 ? 'worn' : 'stone', at(far ? 0.9 : 0, z - 1.5, far ? 0.07 : 0, far ? -0.12 : 0.02))
      if (rnd() < 0.5) b.add(new THREE.BoxGeometry(0.25, 0.02, 2.4), 'worn', at((far ? 0.9 : 0) - 4.4, z - 1.5, far ? 0.07 : 0, far ? 0.04 : 0.18))
    }
    // the fissure: a dark rent, slabs of road heaved up at its lip, rubble in it
    for (let x = -7; x <= 7; x += 1.4) {
      const g = new THREE.BoxGeometry(1.5, 0.12, 2.6 + rnd() * 1.6)
      b.add(g, 'dark', at(x, -3.2 + (rnd() - 0.5) * 1.2 + x * 0.12, (rnd() - 0.5) * 0.5, -0.03))
    }
    for (const x of [-3.3, 0.2, 3.2]) {
      const g = new THREE.BoxGeometry(2.8, 0.4, 2.2)
      g.rotateX(-0.32 - rnd() * 0.15)
      const m = at(x, -5.4, (rnd() - 0.5) * 0.3, 0.25)
      b.add(g, 'stone', m)
      hulls.push(hullOf(g.clone(), m))
    }
    for (let k = 0; k < 14; k++) b.add(boulder(0.3 + rnd() * 0.5, k * 2), 'stone', at((rnd() - 0.5) * 14, -3 + (rnd() - 0.5) * 2.5, rnd() * 3, 0.1))
    // the towers: one across the road snapped in two, one lying out on the dust, one leaning, stumps
    const lying = (x: number, z: number, yaw: number, R: number, H: number, broken: boolean, warm: number, roll = 0) => {
      const m = at(x, z, yaw, R * 0.72).multiply(M4().makeRotationZ(-Math.PI / 2 - (H * 0.5) / R_IN)).multiply(M4().makeRotationY(roll))
      const tw = tower(rnd, R, H, { broken, warm, cool: 0.0 })
      tw.hull.dispose()
      addParts(name, tw.parts, m)
      hulls.push(hullOf(new THREE.BoxGeometry(R * 1.9, H, R * 1.9).translate(0, H / 2, 0), m))
    }
    lying(-20, 7, 0, 4.2, 14, true, 0.06) // (foot at x −20, lying toward the road)
    lying(6.2, 8.5, 0.18, 4.0, 15, false, 0.08, 0.6) // (the top half, beyond the road)
    lying(9, -13, -0.7, 3.6, 19, false, 0.1, 2.2)
    {
      // leaning: tilted toward the road, its foot torn half out of the ground
      const m = at(-13, -12, 0.4).multiply(M4().makeRotationZ(-0.38))
      const tw = tower(rnd, 3.8, 21, { warm: 0.12, broken: false })
      addParts(name, tw.parts, m)
      hulls.push(hullOf(tw.hull, m))
    }
    for (const [x, z, R, H] of [
      [-26, 7, 4.6, 8],
      [-24, 18, 3.6, 11],
      [17, 14, 3.4, 9],
      [-13, -23, 3.2, 7],
      [21, -2, 3.0, 12],
    ]) {
      const m = at(x, z, rnd() * 3)
      const tw = tower(rnd, R, H, { broken: true, warm: 0.05 })
      addParts(name, tw.parts, m)
      hulls.push(hullOf(tw.hull, m))
    }
    // debris: rock, torn panels, girders
    for (let k = 0; k < 34; k++) {
      const a = rnd() * Math.PI * 2,
        r = 6 + rnd() * 20
      const x = Math.sin(a) * r,
        z = Math.cos(a) * r
      if (Math.abs(x) < 5.5) continue // (keep the road open)
      const kind = rnd()
      if (kind < 0.45) {
        const sz = 0.5 + rnd() * 1.4
        const m = at(x, z, rnd() * 3, sz * 0.2)
        b.add(boulder(sz, k * 5), 'stone', m)
        if (sz > 1.1) hulls.push(hullOf(new THREE.IcosahedronGeometry(sz * 0.75, 0), m))
      } else if (kind < 0.8) {
        const g = new THREE.BoxGeometry(1.5 + rnd() * 2.5, 0.12, 1.2 + rnd() * 1.5)
        g.rotateX((rnd() - 0.5) * 1.2)
        g.rotateZ((rnd() - 0.5) * 1.2)
        b.add(g, rnd() < 0.6 ? 'hull' : 'gold', at(x, z, rnd() * 3, 0.35))
      } else {
        const g = new THREE.BoxGeometry(0.35, 0.35, 4 + rnd() * 4)
        g.rotateX((rnd() - 0.5) * 0.5)
        b.add(g, 'dark', at(x, z, rnd() * 3, 0.25))
      }
    }
    // a window still lit, then not
    // a street lamp by the road, still lit, failing
    const lm = at(5.8, 3, 0)
    b.add(new THREE.CylinderGeometry(0.09, 0.14, 5.2, 6).translate(0, 2.6, 0), 'dark', lm)
    b.add(new THREE.BoxGeometry(1.4, 0.12, 0.25).translate(-0.6, 5.2, 0), 'dark', lm)
    const win = mover(name, [[new THREE.BoxGeometry(0.5, 0.14, 0.32).translate(-1.1, 5.1, 0), 'winWarm']])
    place(win, lm)
    fg.updates.push((t, _dt, near) => {
      win.visible = near ? Math.sin(t * 0.37) > -0.6 && !(t % 23 < 0.3) : true
    })
  }

  // ═══ Merge ═══
  for (const g of groups) {
    const bk = buckets.get(g.name)
    if (!bk) continue
    tris += bk.tris
    geos.push(...bk.build(mats, g.root))
  }
  return {
    groups,
    hulls,
    stats: { tris: Math.round(tris), towers: towerSpots.length, hulls: hulls.length, groups: groups.length, pillars: pillarAt.length },
    dispose: () => {
      for (const g of geos) g.dispose()
    },
  }
}
