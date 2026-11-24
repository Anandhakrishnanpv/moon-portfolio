import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../../world/planet'
import { createKitMats } from '../kit'
import { dressGroup } from '../surface'
import { LANDMARKS, R_CEIL, R_IN, RINGS } from '../plan'
import { createEcoMats } from './materials'
import { crystal, flower, fungus, grassTuft, hangingRoot, merge, plain, rock, stalactite, tree, tube, type TreeParts } from './shapes'
import { basisAt, chamberUnder, chartOff, chartOfWorld, frameAt, mulberry, nearestRoad, range, room, roadRoom, worldAt, type Rng } from './util'
import { capGeometry, fallsMaterial, pointsMaterial, waterMaterial, type LakeU, type PointsMat } from './water'

/**
 * Builds the hollow's ecosystem and geology (docs/HOLLOW-MOON.md): the Biological District's alien trees,
 * fungi, crystals, flowers and pale grass, the Crystal Forest, abandoned gardens in the residential quarter,
 * the Black Lake, the channels, the reservoir pool and its waterfall, rock formations in the outer tiers and
 * the Deep, the ceiling's stalactites and hanging roots, spores and dust. Everything static is merged in
 * world space per material per cell (a sector of the chart), so far cells can be hidden; the many small
 * things (grass, flowers) are instanced per cell. Rocks, trunks, stems, crystals and machinery are solid
 * (one convex hull each).
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
type Inst = { geo: THREE.BufferGeometry; mat: THREE.Material; ms: THREE.Matrix4[]; cols: THREE.Color[]; cast: boolean }
type CellData = { statics: Map<THREE.Material, { gs: THREE.BufferGeometry[]; cast: boolean }>; inst: Map<string, Inst>; objs: THREE.Object3D[]; pts: THREE.Vector3[] }
export type EcoCell = { group: THREE.Group; centre: THREE.Vector3; radius: number }
export type EcoBuilt = {
  cells: EcoCell[]
  hulls: Float32Array[]
  points: PointsMat[]
  lake: { centre: THREE.Vector3; u: LakeU }
  lamps: { m: THREE.MeshBasicMaterial; base: THREE.Color }[]
  tris: Record<string, number>
  places: Record<string, unknown>
  dispose: () => void
}

export function buildEco(): EcoBuilt {
  const k = createKitMats()
  const e = createEcoMats()
  const cells = new Map<string, CellData>()
  const hulls: Float32Array[] = []
  const tris: Record<string, number> = {}
  const count = (tag: string, g: THREE.BufferGeometry, n = 1) => {
    const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3
    tris[tag] = (tris[tag] ?? 0) + t * n
  }
  const cellOf = (p: THREE.Vector3) => {
    const [rho, th] = chartOfWorld(p)
    const ceil = p.distanceTo(CENTRE) > R_IN + 20
    const band = rho < 104 ? 0 : rho < 214 ? 1 : 2
    const key = `${ceil ? 'c' : 'g'}${band}:${Math.floor(th / 30)}`
    let c = cells.get(key)
    if (!c) {
      c = { statics: new Map(), inst: new Map(), objs: [], pts: [] }
      cells.set(key, c)
    }
    c.pts.push(p.clone())
    return c
  }
  const posOf = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m)
  /** A static piece: `g` (local) placed by `m`, merged into its cell. */
  const put = (tag: string, g: THREE.BufferGeometry, m: THREE.Matrix4, mat: THREE.Material, o: { solid?: boolean; cast?: boolean; hull?: THREE.Vector3[] } = {}) => {
    if (!g.getAttribute('position')) return
    const w = g.clone().applyMatrix4(m)
    if (o.solid) {
      if (o.hull) hulls.push(new Float32Array(o.hull.flatMap((v) => v.clone().applyMatrix4(m).toArray())))
      else hulls.push(new Float32Array(w.getAttribute('position').array))
    }
    count(tag, w)
    const c = cellOf(posOf(m))
    const s = c.statics.get(mat) ?? { gs: [], cast: o.cast ?? true }
    s.gs.push(w)
    c.statics.set(mat, s)
  }
  const inst = (key: string, geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, col?: THREE.Color, cast = false) => {
    const c = cellOf(posOf(m))
    let i = c.inst.get(key)
    if (!i) {
      i = { geo, mat, ms: [], cols: [], cast }
      c.inst.set(key, i)
    }
    i.ms.push(m)
    i.cols.push(col ?? new THREE.Color(1, 1, 1))
    count(key, geo)
  }
  const obj = (o: THREE.Object3D, at: THREE.Vector3) => cellOf(at).objs.push(o)
  const local = (pos: THREE.Vector3, rot = new THREE.Euler(), s: THREE.Vector3 | number = 1) =>
    new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), typeof s === 'number' ? V(s, s, s) : s)

  // ── Template geometry (built once, placed many times) ──
  const R = mulberry(4111)
  const rocks2 = Array.from({ length: 12 }, () => rock(R, 2, 2 + Math.floor(R() * 3)))
  const rocks1 = Array.from({ length: 8 }, () => rock(R, 1, 2))
  const lanterns = Array.from({ length: 4 }, () => tree(R, 'lantern'))
  const ancients = Array.from({ length: 3 }, () => tree(R, 'ancient'))
  const spires = Array.from({ length: 2 }, () => tree(R, 'spire'))
  const fungiBig = Array.from({ length: 3 }, () => fungus(R, range(R, 4.5, 8), range(R, 2.6, 4.2)))
  const fungiSmall = Array.from({ length: 3 }, () => fungus(R, range(R, 0.8, 1.8), range(R, 0.5, 0.9)))
  const tufts = Array.from({ length: 3 }, () => grassTuft(R, 5))
  const fl = flower()
  const prism = crystal(1, 1)
  const stal = Array.from({ length: 5 }, () => stalactite(R, 1, 1))
  const roots = Array.from({ length: 5 }, () => hangingRoot(R, range(R, 8, 14), 0.18))

  // ── Placers ──
  const placeRock = (tag: string, rho: number, th: number, p: THREE.Vector3, rot: THREE.Euler, s: THREE.Vector3, rng: Rng, small = false, solid = true) => {
    const g = (small ? rocks1 : rocks2)[Math.floor(rng() * (small ? rocks1.length : rocks2.length))]
    put(tag, g, frameAt(rho, th).multiply(local(p, rot, s)), e.rock, { solid })
  }
  const placeTree = (rho: number, th: number, t: TreeParts, yaw: number, s: number, lampMat: THREE.Material) => {
    const m = frameAt(rho, th, -0.15, yaw, s)
    put('trees', t.bark, m, e.bark, { solid: true, hull: t.hull })
    put('trees', t.frond, m, e.frond, { cast: true })
    put('lamps', t.lamp, m, lampMat, { cast: false })
  }
  const placeFungus = (rho: number, th: number, big: boolean, rng: Rng, s = 1) => {
    const f = (big ? fungiBig : fungiSmall)[Math.floor(rng() * 3)]
    const m = frameAt(rho, th, -0.1, rng() * 6.28, s * range(rng, 0.8, 1.2))
    const tilt = new THREE.Matrix4().makeRotationAxis(V(rng() - 0.5, 0, rng() - 0.5).normalize(), (rng() - 0.5) * 0.25)
    m.multiply(tilt)
    const hull: THREE.Vector3[] = []
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * 6.28
      hull.push(V(Math.cos(a) * f.r, -0.3, Math.sin(a) * f.r), V(Math.cos(a) * f.r * 0.6, f.h * 0.8, Math.sin(a) * f.r * 0.6))
    }
    put('fungi', f.stem, m, e.flesh, { solid: big, hull })
    put('fungi', f.cap, m, e.flesh)
    put('fungi', f.gill, m, e.gill, { cast: false })
  }
  const placeCrystal = (rho: number, th: number, p: THREE.Vector3, r: number, h: number, tilt: THREE.Euler, mat: THREE.Material, solid: boolean) => {
    put('crystals', prism, frameAt(rho, th).multiply(local(p, tilt, V(r, h, r))), mat, { solid, cast: false })
  }
  const grassCol = (rng: Rng) => new THREE.Color().setRGB(range(rng, 0.75, 1), range(rng, 0.85, 1.05), range(rng, 0.8, 1))
  const placeGrass = (rho: number, th: number, rng: Rng, s = 1) => {
    const t = Math.floor(rng() * 3)
    inst('grass' + t, tufts[t], e.grass, frameAt(rho, th, -0.02, rng() * 6.28, s * range(rng, 0.7, 1.5)), grassCol(rng))
  }
  const placeFlower = (rho: number, th: number, rng: Rng, s = 1) => {
    const m = frameAt(rho, th, -0.02, rng() * 6.28, s * range(rng, 0.6, 1.8))
    m.multiply(new THREE.Matrix4().makeRotationX((rng() - 0.5) * 0.3))
    const c = new THREE.Color().setHSL(range(rng, 0.45, 0.6), range(rng, 0.05, 0.25), range(rng, 0.7, 0.9))
    inst('petals', fl.petals, e.petal, m, c)
    inst('stems', fl.stem, e.stem, m)
    inst('pistils', fl.pistil, e.pistil, m)
  }
  /** Scatter `n` things over a region (chart rect or disc), with enough room. */
  const scatter = (_rng: Rng, n: number, pick: () => [number, number], need: number, fn: (rho: number, th: number) => void, tries = 6, extra?: (rho: number, th: number) => boolean) => {
    for (let i = 0; i < n; i++)
      for (let t = 0; t < tries; t++) {
        const [rho, th] = pick()
        if (room(rho, th) < need) continue
        if (extra && !extra(rho, th)) continue
        fn(rho, th)
        break
      }
  }
  const inRect = (rng: Rng, r0: number, r1: number, t0: number, t1: number) => (): [number, number] => [range(rng, r0, r1), range(rng, t0, t1)]
  const inDisc = (rng: Rng, rho: number, th: number, r: number, r0 = 0) => (): [number, number] => {
    const a = rng() * 6.28,
      d = Math.sqrt(range(rng, (r0 / r) ** 2, 1)) * r
    return chartOff(rho, th, Math.cos(a) * d, Math.sin(a) * d)
  }
  const dist = (a: [number, number], b: [number, number]) => worldAt(a[0], a[1]).distanceTo(worldAt(b[0], b[1]))

  // ── Places (from the plan; the waterfall's outcrop and the machinery found by room) ──
  const FOREST = LANDMARKS.find((l) => l.key === 'forest')!
  const LAKE = LANDMARKS.find((l) => l.key === 'lake')!
  const forestC: [number, number] = [FOREST.rho, FOREST.theta]
  const lakeC: [number, number] = [LAKE.rho, LAKE.theta]
  // the waterfall's outcrop: the place in the district with just enough room (13 m), nearest a road
  const FALLS: [number, number] = (() => {
    let best: [number, number] = [196, 157],
      bs = Infinity
    for (let rho = 106; rho <= 208; rho += 2)
      for (let th = 150; th <= 197; th += 1) {
        const r = room(rho, th)
        if (r < 13.5) continue
        if (worldAt(rho, th).distanceTo(worldAt(forestC[0], forestC[1])) < FOREST.r + 16) continue
        if (r < bs) {
          bs = r
          best = [rho, th]
        }
      }
    return best
  })()
  const fallsYaw = (() => {
    const n = nearestRoad(FALLS[0], FALLS[1])
    if (!n) return 0
    const { out, side } = basisAt(FALLS[0], FALLS[1])
    const d = n.clone().sub(worldAt(FALLS[0], FALLS[1]))
    return Math.atan2(d.dot(side), d.dot(out))
  })()
  const POOL: [number, number] = (() => {
    const [r, t] = chartOfWorld(V(0, 0, 5.2).applyMatrix4(frameAt(FALLS[0], FALLS[1], 0, fallsYaw)))
    return [r, t]
  })()
  const keepOut: { c: [number, number]; r: number }[] = [
    { c: forestC, r: FOREST.r },
    { c: lakeC, r: LAKE.r + 3 },
    { c: FALLS, r: 13 },
  ]
  const free = (rho: number, th: number, pad = 0) => keepOut.every((o) => dist([rho, th], o.c) > o.r + pad)

  // ═════ 1. The Biological District ═════
  const B = mulberry(9001)
  // The Crystal Forest: giant smoky crystals, leaning out of a common root, smaller ones round them.
  {
    const rng = mulberry(77)
    const clusters = [
      [0, 0, 1],
      [-8, 6, 0.8],
      [7, 8, 0.7],
      [9, -6, 0.85],
      [-7, -8, 0.75],
      [1, 13, 0.55],
      [-13, -1, 0.6],
      [13, 2, 0.5],
    ]
    for (const [cx, cz, s] of clusters) {
      const n = 3 + Math.floor(rng() * 3)
      for (let i = 0; i < n; i++) {
        const h = range(rng, 10, 32) * s * (i === 0 ? 1.15 : 0.7 + rng() * 0.4)
        const r = h * range(rng, 0.06, 0.09)
        const a = rng() * 6.28
        const tilt = new THREE.Euler(Math.cos(a) * range(rng, 0.08, 0.45) * (i ? 1 : 0.3), rng() * 6.28, Math.sin(a) * range(rng, 0.08, 0.45) * (i ? 1 : 0.3))
        placeCrystal(forestC[0], forestC[1], V(cx + (rng() - 0.5) * 2, -0.6, cz + (rng() - 0.5) * 2), r, h, tilt, e.crystal, true)
      }
      // a base of broken rock under each cluster
      placeRock('rocks', forestC[0], forestC[1], V(cx, -0.4, cz), new THREE.Euler(0, rng() * 6, 0), V(2.2 * s + 0.6, 0.9, 2.2 * s + 0.6), rng, false, false)
    }
    scatter(rng, 70, inDisc(rng, forestC[0], forestC[1], FOREST.r + 6, 3), 1, (rho, th) => {
      const h = range(rng, 0.6, 4)
      const tilt = new THREE.Euler((rng() - 0.5) * 1.1, rng() * 6, (rng() - 0.5) * 1.1)
      placeCrystal(rho, th, V(0, -0.2, 0), h * 0.1, h, tilt, rng() < 0.6 ? k.crystal : e.crystal, h > 2.2)
    })
    scatter(rng, 380, inDisc(rng, forestC[0], forestC[1], FOREST.r + 8), 0.4, (rho, th) => placeGrass(rho, th, rng, 0.8))
    scatter(rng, 60, inDisc(rng, forestC[0], forestC[1], FOREST.r + 4), 0.4, (rho, th) => placeFlower(rho, th, rng))
  }
  // Trees: lantern trees and spires through the district (and round its edges).
  const trees: [number, number][] = []
  scatter(
    B,
    34,
    inRect(B, 106, 210, 150, 197),
    4,
    (rho, th) => {
      trees.push([rho, th])
      const sp = B() < 0.22
      const t = sp ? spires[Math.floor(B() * spires.length)] : lanterns[Math.floor(B() * lanterns.length)]
      placeTree(rho, th, t, B() * 6.28, range(B, 0.8, 1.15), B() < 0.6 ? e.lampG : e.lampB)
    },
    14,
    (rho, th) => free(rho, th, 4) && trees.every((p) => dist(p, [rho, th]) > 10),
  )
  // Fungi: groves of giant parasols, small ones round them.
  scatter(
    B,
    14,
    inRect(B, 106, 210, 150, 197),
    6,
    (rho, th) => {
      const n = 2 + Math.floor(B() * 3)
      for (let i = 0; i < n; i++) {
        const [r2, t2] = chartOff(rho, th, (B() - 0.5) * 9, (B() - 0.5) * 9)
        if (room(r2, t2) > 3) placeFungus(r2, t2, true, B)
      }
      for (let i = 0; i < 8; i++) {
        const [r2, t2] = chartOff(rho, th, (B() - 0.5) * 14, (B() - 0.5) * 14)
        if (room(r2, t2) > 1) placeFungus(r2, t2, false, B)
      }
    },
    10,
    (rho, th) => free(rho, th, 5) && trees.every((p) => dist(p, [rho, th]) > 6),
  )
  // Ground cover: pale grass everywhere there's room, thicker round the trees; flowers in drifts.
  scatter(B, 2600, inRect(B, 104, 212, 150, 198), 0.3, (rho, th) => placeGrass(rho, th, B), 3, (rho, th) => free(rho, th, -2))
  for (const t of trees) scatter(B, 22, inDisc(B, t[0], t[1], 7, 1.5), 0.3, (rho, th) => placeGrass(rho, th, B, 1.2), 2)
  scatter(
    B,
    26,
    inRect(B, 106, 210, 150, 197),
    2,
    (rho, th) => scatter(B, 14, inDisc(B, rho, th, 4), 0.3, (r2, t2) => placeFlower(r2, t2, B), 2),
    4,
    (rho, th) => free(rho, th),
  )
  // Small crystal growths in the district (kit crystal), in clumps.
  scatter(
    B,
    12,
    inRect(B, 106, 210, 150, 197),
    2,
    (rho, th) => {
      for (let i = 0; i < 6; i++) {
        const h = range(B, 0.4, 2.2)
        placeCrystal(rho, th, V((B() - 0.5) * 1.6, -0.1, (B() - 0.5) * 1.6), h * 0.12, h, new THREE.Euler((B() - 0.5) * 1.2, B() * 6, (B() - 0.5) * 1.2), k.crystal, false)
      }
    },
    6,
    (rho, th) => free(rho, th),
  )

  const machinery: [number, number][] = []
  const formationsAll: [number, number][] = []
  // Abandoned machinery, overgrown: a fallen tank bound down by roots; a gantry with a tree grown through it.
  {
    const rng = mulberry(313)
    const spots: [number, number][] = []
    scatter(rng, 2, inRect(rng, 110, 205, 151, 196), 9, (rho, th) => spots.push([rho, th]), 40, (rho, th) => free(rho, th, 6) && trees.every((p) => dist(p, [rho, th]) > 9) && spots.every((p) => dist(p, [rho, th]) > 30))
    const [tank, gantry] = spots
    machinery.push(...spots)
    if (tank) {
      const F = frameAt(tank[0], tank[1], 0, rng() * 6)
      const body = new THREE.CylinderGeometry(1.7, 1.7, 9, 18, 1)
      body.rotateZ(Math.PI / 2)
      const tilt = local(V(0, 1.1, 0), new THREE.Euler(0.05, 0, 0.06))
      put('machinery', body, F.clone().multiply(tilt), k.hull, { solid: true })
      for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) {
        const rib = new THREE.TorusGeometry(1.74, 0.09, 5, 20)
        rib.rotateY(Math.PI / 2)
        rib.translate(x, 0, 0)
        put('machinery', rib, F.clone().multiply(tilt), k.worn)
      }
      for (const x of [-4.55, 4.55]) {
        const cap = new THREE.CylinderGeometry(1.2, 1.55, 0.4, 14)
        cap.rotateZ(Math.PI / 2)
        cap.translate(x + Math.sign(x) * 0.15, 0, 0)
        put('machinery', cap, F.clone().multiply(tilt), k.dark)
      }
      const foil = new THREE.CylinderGeometry(1.72, 1.72, 2.0, 18, 1, true, 0.6, 2.2)
      foil.rotateZ(Math.PI / 2)
      foil.translate(-1.1, 0, 0)
      put('machinery', foil, F.clone().multiply(tilt), k.gold)
      // roots over it, into the ground either side
      for (const x of [-3.3, -1.4, 0.7, 2.9]) {
        const z = (rng() - 0.5) * 0.6
        put('roots', tube([V(x, -0.4, -2.8), V(x + 0.2, 1.3, -1.9), V(x + 0.4, 3.0, 0), V(x + 0.3, 1.4, 1.9 + z), V(x, -0.4, 3)], (t) => 0.16 + 0.1 * Math.sin(t * 3.14), 14, 5), F, e.bark)
      }
      for (let i = 0; i < 40; i++) placeGrass(...chartOff(tank[0], tank[1], (rng() - 0.5) * 12, (rng() - 0.5) * 8), rng, 1.2)
      placeFungus(...chartOff(tank[0], tank[1], 5.5, 3), false, rng, 1.4)
      placeFungus(...chartOff(tank[0], tank[1], -5, -2.5), false, rng, 1.2)
    }
    if (gantry) {
      const F = frameAt(gantry[0], gantry[1], 0, rng() * 6)
      const posts = [V(-3, 0, -2.4), V(3, 0, -2.4), V(-3, 0, 2.4), V(3, 0, 2.4)]
      for (const p of posts) {
        const post = new THREE.BoxGeometry(0.45, 7.5, 0.45)
        post.translate(p.x, 3.5, p.z)
        put('machinery', post, F, k.worn, { solid: true })
        // a vine up the post
        const pts: THREE.Vector3[] = []
        for (let i = 0; i <= 16; i++) {
          const a = i * 0.9 + p.x
          pts.push(V(p.x + Math.cos(a) * 0.32, (i / 16) * 6.8, p.z + Math.sin(a) * 0.32))
        }
        put('vines', tube(pts, () => 0.045, 40, 3, false), F, e.stem)
      }
      for (const z of [-2.4, 2.4]) {
        const beam = new THREE.BoxGeometry(6.6, 0.5, 0.5)
        beam.translate(0, 7.3, z)
        put('machinery', beam, F, k.worn)
      }
      const fallen = new THREE.BoxGeometry(0.5, 0.5, 6.2)
      fallen.rotateX(0.35)
      fallen.translate(3.6, 0.9, 0)
      put('machinery', fallen, F, k.worn, { solid: true })
      const head = new THREE.BoxGeometry(2.2, 1.0, 1.6)
      head.translate(-1.2, 6.5, 0)
      put('machinery', head, F, k.dark)
      const lens = new THREE.BoxGeometry(0.5, 0.25, 0.08)
      lens.translate(-1.2, 6.2, 0.82)
      put('machinery', lens, F, k.amberDim, { cast: false })
      // a tree grown up through the frame, its roots over the plinth
      placeTree(gantry[0], gantry[1], lanterns[0], rng() * 6, 0.85, e.lampG)
      const plate = new THREE.BoxGeometry(7.4, 0.35, 6.0)
      plate.translate(0, 0.05, 0)
      put('machinery', plate, F, k.metal)
      for (let i = 0; i < 50; i++) placeGrass(...chartOff(gantry[0], gantry[1], (rng() - 0.5) * 12, (rng() - 0.5) * 12), rng, 1.1)
    }
  }

  // ═════ The waterfall: a rock outcrop with a ledge, an old conduit spilling from it into a reservoir pool ═════
  const lakeU: LakeU = {
    uLakeC: { value: worldAt(lakeC[0], lakeC[1], 0.06) },
    uLakeE: { value: basisAt(lakeC[0], lakeC[1]).side },
    uLakeN: { value: basisAt(lakeC[0], lakeC[1]).out },
    uRip: { value: new THREE.Vector4(0, 0, -100, 0) },
    uWake: { value: 0 },
  }
  const water = waterMaterial({ key: 'run', ripple: 0.12, scale: 0.9, flow: 0.5 })
  const poolWater = waterMaterial({ key: 'pool', ripple: 0.28, scale: 1.3, flow: 1.1 })
  const lakeWater = waterMaterial({ key: 'lake', ripple: 0.025, scale: 0.35, flow: 0.08, lake: lakeU })
  const falls = fallsMaterial()
  const points: PointsMat[] = []
  const owned: THREE.Material[] = [water, poolWater, lakeWater, falls]
  {
    const rng = mulberry(5150)
    // the cliff's face toward the nearest road, the pool before it
    const F = frameAt(FALLS[0], FALLS[1], 0, fallsYaw)
    const at = (x: number, y: number, z: number) => V(x, y, z)
    const cliff: [THREE.Vector3, THREE.Vector3, number][] = [
      [at(0, 4.5, -4.5), V(5.5, 6.5, 4.2), 0.1],
      [at(-5.5, 3.2, -3.5), V(4.2, 5, 4), 0.3],
      [at(5.8, 3.0, -3.2), V(4.4, 4.6, 3.8), -0.2],
      [at(-1.5, 9.5, -5.5), V(5, 3.4, 4.5), 0.5],
      [at(3.2, 8.2, -5.5), V(3.6, 3.0, 3.6), 1.2],
      [at(-9.5, 1.5, -1.5), V(2.8, 2.6, 2.8), 2],
      [at(9.8, 1.4, -1.0), V(2.6, 2.2, 2.8), 0.8],
    ]
    for (const [p, s, ry] of cliff) put('rocks', rocks2[Math.floor(rng() * 12)], F.clone().multiply(local(p, new THREE.Euler(0, ry, 0), s)), e.rock, { solid: true })
    // the ledge: a flat slab jutting out at 10.5 m
    const ledge = rocks1[2]
    put('rocks', ledge, F.clone().multiply(local(at(0, 10.6, -1.2), new THREE.Euler(0, 0.2, 0), V(3.2, 0.7, 2.4))), e.rock, { solid: true })
    // the conduit (an old machine-cut pipe, broken off), its mouth over the ledge's lip
    const pipe = new THREE.CylinderGeometry(0.55, 0.55, 4.2, 14, 1, true)
    pipe.rotateX(Math.PI / 2)
    pipe.translate(0, 11.4, -0.6)
    put('machinery', pipe, F, k.worn)
    const flange = new THREE.TorusGeometry(0.6, 0.12, 6, 16)
    flange.translate(0, 11.4, 1.4)
    put('machinery', flange, F, k.dark)
    // the sheet: from the pipe's mouth, falling in an arc to the pool
    const sp: number[] = [],
      su: number[] = [],
      si: number[] = []
    const N = 18
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const y = 11.3 - t * 11.4
      const z = 1.5 + 1.9 * Math.sqrt(t)
      const w = 0.55 + t * 0.9
      sp.push(-w, y, z, w, y, z)
      su.push(0, 1 - t, 1, 1 - t)
      if (i < N) si.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const sheet = new THREE.BufferGeometry()
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
    sheet.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2))
    sheet.setIndex(si)
    sheet.applyMatrix4(F)
    const sheetMesh = new THREE.Mesh(sheet, falls)
    sheetMesh.renderOrder = 3
    obj(sheetMesh, posOf(F))
    // the pool at its foot
    const poolM = F.clone().multiply(local(V(0, 0, 5.2)))
    const pool = new THREE.Mesh(
      capGeometry(poolM, (a) => 5.6 + Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 5) * 0.3, 0.07, 6, 48),
      poolWater,
    )
    pool.receiveShadow = true
    obj(pool, posOf(poolM))
    count('water', pool.geometry)
    // rim stones round the pool (the cliff side is the rock itself)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rng() * 0.2
      if (Math.sin(a) < -0.55) continue
      const r = 5.9 + Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 5) * 0.3
      put('rocks', rocks1[Math.floor(rng() * 8)], F.clone().multiply(local(V(Math.cos(a) * r, -0.15, 5.2 + Math.sin(a) * r), new THREE.Euler(rng(), rng() * 6, rng()), V(range(rng, 0.6, 1.1), range(rng, 0.35, 0.6), range(rng, 0.6, 1.1)))), e.rock)
    }
    // mist where it lands
    {
      const n = 240
      const pos = new Float32Array(n * 3),
        seed = new Float32Array(n)
      const base = new THREE.Vector3()
      for (let i = 0; i < n; i++) {
        base.set((rng() - 0.5) * 4, 0.2, 3.2 + (rng() - 0.5) * 2.5).applyMatrix4(F)
        base.toArray(pos, i * 3)
        seed[i] = rng()
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
      const m = pointsMaterial({ color: 0xb8c4c8, size: 0.9, alpha: 0.18, far: 70, drift: 0.6, rise: 0.12, up: basisAt(FALLS[0], FALLS[1]).up })
      points.push(m)
      const pts = new THREE.Points(g, m)
      pts.frustumCulled = false
      obj(pts, posOf(F))
    }
    // ferns of grass and flowers round the pool, two trees over it
    for (let i = 0; i < 120; i++) {
      const a = rng() * 6.28,
        r = range(rng, 6.5, 12)
      const [r2, t2] = chartOff(...(chartOfWorld(posOf(poolM)) as [number, number]), Math.cos(a) * r, Math.sin(a) * r)
      if (roadRoom(r2, t2) > 0.5) placeGrass(r2, t2, rng, 1.2)
    }
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28,
        r = range(rng, 6.4, 9)
      const [r2, t2] = chartOff(...(chartOfWorld(posOf(poolM)) as [number, number]), Math.cos(a) * r, Math.sin(a) * r)
      if (roadRoom(r2, t2) > 0.5) placeFlower(r2, t2, rng)
    }
    const [tr1, tt1] = chartOfWorld(V(-8.5, 0, -6).applyMatrix4(F))
    if (room(tr1, tt1) > 3) placeTree(tr1, tt1, lanterns[2], 1, 0.9, e.lampB)
    const [tr2, tt2] = chartOfWorld(V(8, 0, -7.5).applyMatrix4(F))
    if (room(tr2, tt2) > 3) placeTree(tr2, tt2, spires[0], 2, 0.85, e.lampG)
  }

  // ═════ Channels: narrow runs of black water beside the roads, under the crossings ═════
  {
    const lateral = (rho: number, th: number, off: number): [number, number] => [rho, th + ((off / (R_IN * Math.sin(rho / R_IN))) * 180) / Math.PI]
    const lines: [number, number][][] = []
    // beside the east residential road, on the biological side
    {
      const l: [number, number][] = []
      for (let rho = 110; rho <= 206; rho += 1.5) l.push(lateral(rho, 190, -9.5))
      lines.push(l)
    }
    // beside the Outer Ring, outside it, from the forest's edge past the residential road
    {
      const l: [number, number][] = []
      for (let th = 177; th <= 209; th += 0.8) l.push([RINGS.outer + 10, th])
      lines.push(l)
    }
    // beside the west residential road, short
    {
      const l: [number, number][] = []
      for (let rho = 108; rho <= 150; rho += 1.5) l.push(lateral(rho, 230, 9.5))
      lines.push(l)
    }
    const W = 0.7 // half-width of the water
    for (const l of lines) {
      // runs where the channel is in the open (clear of chambers, landmarks; out of road bands except at
      // crossings, where it runs on beneath the road: the water simply isn't drawn there)
      let run: [number, number][] = []
      const flush = () => {
        if (run.length < 4) {
          run = []
          return
        }
        const pos: number[] = [],
          kerb: THREE.BufferGeometry[] = []
        const P = run.map(([r, t]) => worldAt(r, t, 0.045))
        for (let i = 0; i < P.length; i++) {
          const a = P[Math.max(0, i - 1)],
            b = P[Math.min(P.length - 1, i + 1)]
          const up = P[i].clone().sub(CENTRE).normalize()
          const side = new THREE.Vector3().crossVectors(b.clone().sub(a), up).normalize()
          const l0 = P[i].clone().addScaledVector(side, -W),
            l1 = P[i].clone().addScaledVector(side, W)
          pos.push(...l0.toArray(), ...l1.toArray())
          // stone kerbs either side: low, flush-topped (0.12 m)
          for (const s of [-1, 1]) {
            const c = P[i].clone().addScaledVector(side, s * (W + 0.22)).addScaledVector(up, 0.02)
            if (i < P.length - 1) {
              const nx = P[i + 1].clone().addScaledVector(side, s * (W + 0.22)).addScaledVector(up, 0.02)
              const box = new THREE.BoxGeometry(0.44, 0.16, c.distanceTo(nx) + 0.05)
              const m = new THREE.Matrix4().lookAt(c, nx, up)
              m.setPosition(c.clone().lerp(nx, 0.5))
              box.applyMatrix4(m)
              kerb.push(box)
            }
          }
        }
        const idx: number[] = []
        for (let i = 0; i < P.length - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        g.setIndex(idx)
        g.computeVertexNormals()
        const n = g.getAttribute('normal') as THREE.BufferAttribute
        for (let i = 0; i < n.count; i++) {
          const u = new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).sub(CENTRE).normalize()
          n.setXYZ(i, u.x, u.y, u.z)
        }
        const mesh = new THREE.Mesh(g, water)
        mesh.receiveShadow = true
        obj(mesh, P[Math.floor(P.length / 2)])
        count('water', g)
        const km = merge(kerb)
        put('kerbs', km, new THREE.Matrix4(), k.stone, { cast: false })
        km.dispose()
        run = []
      }
      for (const p of l) {
        const ok = roadRoom(p[0], p[1]) > 1.3 && room(p[0], p[1], false) > 1 && dist(p, forestC) > FOREST.r + 2 && dist(p, POOL) > 7.5 && dist(p, FALLS) > 12
        if (ok) run.push(p)
        else flush()
      }
      flush()
    }
  }

  // ═════ 2. Abandoned gardens in the residential quarter of the megacity (sparse) ═════
  {
    const rng = mulberry(2024)
    const gardens: [number, number][] = []
    scatter(rng, 7, inRect(rng, 40, 100, 198, 262), 7, (rho, th) => gardens.push([rho, th]), 30, (rho, th) => gardens.every((g) => dist(g, [rho, th]) > 22))
    for (const g of gardens) {
      // a low ring of planter stone, half buried, broken
      const F = frameAt(g[0], g[1], 0, rng() * 6)
      for (let i = 0; i < 14; i++) {
        if (rng() < 0.25) continue
        const a = (i / 14) * Math.PI * 2
        const blk = new THREE.BoxGeometry(2.0, 0.5, 0.5)
        blk.rotateY(-a + Math.PI / 2)
        blk.rotateZ((rng() - 0.5) * 0.15)
        blk.translate(Math.cos(a) * 4.6, 0.1, Math.sin(a) * 4.6)
        put('gardens', blk, F, k.stone, { cast: true })
      }
      if (rng() < 0.7) placeTree(g[0], g[1], lanterns[Math.floor(rng() * 4)], rng() * 6, range(rng, 0.45, 0.6), e.lampG)
      scatter(rng, 70, inDisc(rng, g[0], g[1], 5.5), 0.3, (r2, t2) => placeGrass(r2, t2, rng), 2)
      scatter(rng, 10, inDisc(rng, g[0], g[1], 4.2, 1), 0.3, (r2, t2) => placeFlower(r2, t2, rng, 0.8), 2)
      for (let i = 0; i < 3; i++) placeFungus(...chartOff(g[0], g[1], (rng() - 0.5) * 6, (rng() - 0.5) * 6), false, rng, 1.3)
    }
  }

  // ═════ 3. The Black Lake ═════
  {
    const rng = mulberry(666)
    const F = frameAt(lakeC[0], lakeC[1])
    const shore = (a: number) => LAKE.r * (1 + 0.07 * Math.sin(a * 3 + 0.4) + 0.05 * Math.sin(a * 7 + 2) + 0.03 * Math.sin(a * 13))
    const lake = new THREE.Mesh(capGeometry(F, shore, 0.06, 14, 96), lakeWater)
    lake.receiveShadow = true
    obj(lake, posOf(F))
    count('water', lake.geometry)
    // the shore: flat dark stones half in the water, boulders, a margin of wet regolith
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rng() * 0.1
      const r = shore(a) + range(rng, -0.6, 1.2)
      const [r2, t2] = chartOff(lakeC[0], lakeC[1], Math.cos(a) * r, Math.sin(a) * r)
      const big = rng() < 0.22
      const s = big ? range(rng, 1.4, 2.6) : range(rng, 0.5, 1.2)
      placeRock('rocks', r2, t2, V(0, -s * 0.35, 0), new THREE.Euler(rng() * 0.4, rng() * 6, rng() * 0.4), V(s * range(rng, 1, 1.6), s * range(rng, 0.4, 0.8), s), rng, !big, big)
    }
    // ancient trees round it, roots reaching into the water
    const ring: [number, number][] = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng() * 0.4
      const r = shore(a) + range(rng, 5, 11)
      const [r2, t2] = chartOff(lakeC[0], lakeC[1], Math.cos(a) * r, Math.sin(a) * r)
      if (room(r2, t2) < 4) continue
      ring.push([r2, t2])
      placeTree(r2, t2, ancients[i % 3], rng() * 6, range(rng, 0.9, 1.2), e.lampB)
      // roots down the bank into the lake
      const T = frameAt(r2, t2)
      const toLake = worldAt(lakeC[0], lakeC[1]).sub(worldAt(r2, t2))
      const { out, side } = basisAt(r2, t2)
      const lx = toLake.dot(side),
        lz = toLake.dot(out)
      const d = Math.hypot(lx, lz)
      const ux = lx / d,
        uz = lz / d
      for (let j = 0; j < 3; j++) {
        const o = (j - 1) * 1.4
        const reach = r - shore(a) + range(rng, 1, 3)
        put('roots', tube([V(-uz * o * 0.3, 0.8, ux * o * 0.3), V(ux * reach * 0.35 - uz * o, 0.5, uz * reach * 0.35 + ux * o), V(ux * reach * 0.75 - uz * o * 1.3, 0.1, uz * reach * 0.75 + ux * o * 1.3), V(ux * reach - uz * o * 1.5, -0.25, uz * reach + ux * o * 1.5)], (t) => 0.32 * (1 - 0.7 * t), 10, 5), T, e.bark)
      }
    }
    scatter(rng, 420, inDisc(rng, lakeC[0], lakeC[1], LAKE.r + 16, LAKE.r + 2.5), 0.3, (r2, t2) => placeGrass(r2, t2, rng, 1.1), 3)
    scatter(rng, 50, inDisc(rng, lakeC[0], lakeC[1], LAKE.r + 9, LAKE.r + 2.5), 0.3, (r2, t2) => placeFlower(r2, t2, rng, 0.9), 3)
    scatter(rng, 10, inDisc(rng, lakeC[0], lakeC[1], LAKE.r + 14, LAKE.r + 4), 3, (r2, t2) => placeFungus(r2, t2, rng() < 0.5, rng, 0.8), 4)
    // a faint mist lying on the water
    {
      const n = 300
      const pos = new Float32Array(n * 3),
        seed = new Float32Array(n)
      const v = new THREE.Vector3()
      for (let i = 0; i < n; i++) {
        const a = rng() * 6.28,
          r = Math.sqrt(rng()) * LAKE.r
        v.set(Math.cos(a) * r, range(rng, 0.3, 1.6), Math.sin(a) * r).applyMatrix4(F)
        v.toArray(pos, i * 3)
        seed[i] = rng()
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
      const m = pointsMaterial({ color: 0x9aa6ac, size: 2.4, alpha: 0.05, far: 120, drift: 1.2 })
      points.push(m)
      const p = new THREE.Points(g, m)
      p.frustumCulled = false
      obj(p, posOf(F))
    }
  }

  // ═════ 4. Geology: formations in the outer tiers and in the Deep ═════
  {
    const rng = mulberry(1969)
    const formations: [number, number][] = []
    const formation = (rho: number, th: number) => {
      formations.push([rho, th])
      formationsAll.push([rho, th])
      const kind = rng()
      const yaw = rng() * 6.28
      const F = (p: THREE.Vector3, r: THREE.Euler, s: THREE.Vector3) => placeRock('rocks', rho, th, p.applyAxisAngle(V(0, 1, 0), yaw), new THREE.Euler(r.x, r.y + yaw, r.z), s, rng)
      if (kind < 0.3) {
        // a tor: boulders stacked, settled
        let y = 0
        const n = 3 + Math.floor(rng() * 3)
        for (let i = 0; i < n; i++) {
          const s = range(rng, 2.2, 4.2) * (1 - i * 0.12)
          F(V((rng() - 0.5) * 2.5, y + s * 0.35, (rng() - 0.5) * 2.5), new THREE.Euler(rng(), rng() * 6, rng()), V(s * range(rng, 0.9, 1.3), s * range(rng, 0.6, 0.9), s * range(rng, 0.9, 1.3)))
          y += s * 0.95
        }
      } else if (kind < 0.55) {
        // strata: tilted slabs, side by side, as if the floor had buckled
        const tilt = range(rng, 0.35, 0.9)
        const n = 2 + Math.floor(rng() * 3)
        for (let i = 0; i < n; i++)
          F(V((i - n / 2) * 2.6, range(rng, 1.5, 3), (rng() - 0.5) * 1.5), new THREE.Euler(0, (rng() - 0.5) * 0.2, tilt + (rng() - 0.5) * 0.15), V(range(rng, 5, 8), range(rng, 1.1, 1.8), range(rng, 3, 4.5)))
      } else if (kind < 0.72) {
        // a pinnacle, fallen blocks at its foot
        const h = range(rng, 7, 13)
        F(V(0, h * 0.45, 0), new THREE.Euler((rng() - 0.5) * 0.15, rng() * 6, (rng() - 0.5) * 0.15), V(range(rng, 2.4, 3.4), h, range(rng, 2.4, 3.4)))
        for (let i = 0; i < 3; i++) F(V(range(rng, 3, 5) * (rng() < 0.5 ? -1 : 1), 0.6, range(rng, -4, 4)), new THREE.Euler(rng(), rng() * 6, rng()), V(range(rng, 1.4, 2.4), range(rng, 1, 1.6), range(rng, 1.4, 2.4)))
      } else if (kind < 0.86) {
        // a ridge: a long fractured back
        for (let i = 0; i < 3; i++) F(V((i - 1) * 5.5, range(rng, 1.4, 2.4), (rng() - 0.5) * 1.5), new THREE.Euler((rng() - 0.5) * 0.2, (rng() - 0.5) * 0.4, (rng() - 0.5) * 0.2), V(range(rng, 3.8, 5), range(rng, 2.8, 4.5), range(rng, 3, 4)))
      } else {
        // exposed foundations: rock heaped over something built — ribs and a hull plate show through
        F(V(0, 1.2, 0), new THREE.Euler(0, rng(), 0), V(6, 3.4, 4.5))
        F(V(4.5, 0.8, 2), new THREE.Euler(rng(), rng(), rng()), V(2.6, 2.2, 2.6))
        const M = frameAt(rho, th, 0, yaw)
        for (let i = 0; i < 4; i++) {
          const rib = new THREE.TorusGeometry(5.2, 0.22, 4, 14, Math.PI * range(rng, 0.45, 0.7))
          rib.scale(1, 1, 2.2)
          rib.rotateZ(range(rng, 0.2, 0.6))
          rib.translate(-1.5, -1.8, -2.2 + i * 1.5)
          put('ribs', rib, M, k.worn)
        }
        const plate = new THREE.BoxGeometry(5.5, 3.2, 0.35)
        plate.rotateX(-0.45)
        plate.rotateY(0.3)
        plate.translate(-3.5, 0.6, 3.2)
        put('ribs', plate, M, k.hull, { solid: true })
        const box = new THREE.BoxGeometry(1.6, 1.2, 1.2)
        box.rotateY(0.6)
        box.translate(-5.6, 0.3, 1.0)
        put('ribs', box, M, k.dark, { solid: true })
      }
      // debris round it
      for (let i = 0; i < 5; i++) {
        const a = rng() * 6.28,
          r = range(rng, 5, 10)
        const [r2, t2] = chartOff(rho, th, Math.cos(a) * r, Math.sin(a) * r)
        if (room(r2, t2) < 1.5) continue
        const s = range(rng, 0.4, 1.4)
        placeRock('debris', r2, t2, V(0, s * 0.2, 0), new THREE.Euler(rng(), rng() * 6, rng()), V(s * range(rng, 0.8, 1.4), s * range(rng, 0.5, 0.9), s), rng, true, s > 0.8)
      }
    }
    const far = (rho: number, th: number) => free(rho, th, 8) && formations.every((f) => dist(f, [rho, th]) > 24) && trees.every((p) => dist(p, [rho, th]) > 10)
    scatter(rng, 40, inRect(rng, 150, 210, 0, 360), 11, formation, 40, far)
    scatter(rng, 34, inRect(rng, 238, 302, 0, 360), 11, formation, 40, far)
  }

  // ═════ 5. The ceiling: stalactites and hanging roots over the biological and residential sectors, and
  // round the Throat's opening ═════
  {
    const rng = mulberry(4242)
    const hangOver = (rho: number, th: number, isRoot: boolean) => {
      const under = chamberUnder(rho, th)
      const cap = under ? Math.max(2, 47 - under - 5) : rho < 40 ? 10 : 22
      const F = frameAt(rho, th, 0, rng() * 6.28, 1, R_CEIL)
      if (isRoot) {
        const L = Math.min(cap, range(rng, 6, 20))
        const g = roots[Math.floor(rng() * roots.length)]
        put('ceiling', g, F.clone().multiply(new THREE.Matrix4().makeScale(range(rng, 0.8, 1.4), L / 12, range(rng, 0.8, 1.4))), e.root, { cast: false })
      } else {
        const L = Math.min(cap, range(rng, 2.5, 13))
        const r = L * range(rng, 0.1, 0.16)
        put('ceiling', stal[Math.floor(rng() * stal.length)], F.clone().multiply(new THREE.Matrix4().makeScale(r, L, r)), e.rock, { cast: false })
      }
    }
    // clusters over the two sectors
    for (let i = 0; i < 46; i++) {
      const rho = range(rng, 112, 210),
        th = range(rng, 152, 264)
      const roots2 = th < 196 || rng() < 0.4
      const n = 3 + Math.floor(rng() * 6)
      for (let j = 0; j < n; j++) {
        const [r2, t2] = chartOff(rho, th, (rng() - 0.5) * 10, (rng() - 0.5) * 10)
        hangOver(r2, t2, roots2 && rng() < 0.7)
      }
    }
    // round the Throat's opening (the shaft's wall at 25.5 m; the spiral within 24.5 m: these from 29 m)
    for (let i = 0; i < 70; i++) {
      const a = rng() * 360
      const h = range(rng, 29, 46)
      hangOver((h / R_CEIL) * R_IN, a, rng() < 0.35)
    }
  }

  // ═════ 6. Atmosphere: humid spores in the biological district (some larger, slow, faintly lit — near
  // only), dust motes in the megacity ═════
  {
    const rng = mulberry(31337)
    const cloud = (n: number, pick: () => [number, number], h0: number, h1: number, mat: PointsMat) => {
      const pos = new Float32Array(n * 3),
        seed = new Float32Array(n)
      const c = new THREE.Vector3()
      for (let i = 0; i < n; i++) {
        const [rho, th] = pick()
        const p = worldAt(rho, th, range(rng, h0, h1))
        p.toArray(pos, i * 3)
        c.add(p)
        seed[i] = rng()
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
      points.push(mat)
      const p = new THREE.Points(g, mat)
      p.frustumCulled = false
      obj(p, c.multiplyScalar(1 / n))
    }
    const sporeM = pointsMaterial({ color: 0xbfe3cf, size: 0.07, alpha: 0.55, far: 45, drift: 1.6 })
    const floaterM = pointsMaterial({ color: 0x9fdcc8, size: 0.32, alpha: 0.35, far: 28, drift: 3.5, additive: true })
    const dustM = pointsMaterial({ color: 0xc9c4b8, size: 0.05, alpha: 0.4, far: 40, drift: 2.2 })
    for (let s = 0; s < 3; s++) {
      const t0 = 150 + s * 16
      cloud(700, inRect(rng, 104, 212, t0, t0 + 16), 0.3, 16, sporeM)
      cloud(60, inRect(rng, 104, 212, t0, t0 + 16), 1, 9, floaterM)
    }
    for (let s = 0; s < 12; s++) cloud(260, inRect(rng, 30, 104, s * 30, s * 30 + 30), 0.5, 30, dustM)
  }

  // ── Finish: merge each cell's statics per material, instance its small things ──
  const built: EcoCell[] = []
  const geos: THREE.BufferGeometry[] = []
  for (const [, c] of cells) {
    const group = new THREE.Group()
    for (const [mat, s] of c.statics) {
      const g = mergeGeometries(s.gs.map(plain))
      for (const x of s.gs) x.dispose()
      if (!g) continue
      geos.push(g)
      const mesh = new THREE.Mesh(g, mat)
      const basic = (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial
      mesh.castShadow = s.cast && !basic && !mat.transparent
      mesh.receiveShadow = !basic
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
    for (const [, i] of c.inst) {
      const m = new THREE.InstancedMesh(i.geo, i.mat, i.ms.length)
      i.ms.forEach((x, j) => {
        m.setMatrixAt(j, x)
        m.setColorAt(j, i.cols[j])
      })
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.computeBoundingSphere()
      m.castShadow = i.cast
      m.receiveShadow = true
      group.add(m)
    }
    for (const o of c.objs) group.add(o)
    dressGroup(group)
    const centre = new THREE.Vector3()
    for (const p of c.pts) centre.add(p)
    centre.multiplyScalar(1 / Math.max(1, c.pts.length))
    let radius = 0
    for (const p of c.pts) radius = Math.max(radius, p.distanceTo(centre))
    built.push({ group, centre, radius })
  }
  const templates = [...rocks2, ...rocks1, ...lanterns.flatMap((t) => [t.bark, t.frond, t.lamp]), ...ancients.flatMap((t) => [t.bark, t.frond, t.lamp]), ...spires.flatMap((t) => [t.bark, t.frond, t.lamp]), ...fungiBig.flatMap((f) => [f.stem, f.cap, f.gill]), ...fungiSmall.flatMap((f) => [f.stem, f.cap, f.gill]), ...stal, ...roots, prism]
  for (const g of templates) g.dispose()
  const lamps = [e.lampG, e.lampB, e.pistil].map((m) => ({ m, base: m.color.clone() }))
  return {
    cells: built,
    hulls,
    points,
    lake: { centre: worldAt(lakeC[0], lakeC[1]), u: lakeU },
    lamps,
    tris,
    places: { falls: FALLS, fallsYaw, pool: POOL, forest: forestC, lake: lakeC, machinery: machinery, formations: formationsAll },
    dispose: () => {
      for (const c of built)
        c.group.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh || (o as THREE.Points).isPoints) m.geometry.dispose()
        })
      for (const g of geos) g.dispose()
      for (const g of [...tufts, fl.petals, fl.stem, fl.pistil]) g.dispose()
      for (const m of [...Object.values(k), ...Object.values(e), ...owned, ...points]) m.dispose()
    },
  }
}
