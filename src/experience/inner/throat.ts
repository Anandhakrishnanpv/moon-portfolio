import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { caveBase } from '../terrain/heightfield'
import { dirOfLocal, TUBE } from '../world/cavePlace'
import { CENTRE, PLANET_R } from '../world/planet'
import { EAST, NORTH, POLE, R_CEIL, R_IN, THROAT } from './plan'

/**
 * The Throat (docs/HOLLOW-MOON.md): the way from the research hall down into the hollow.
 *  - A door in the hall's end wall (Cave.tsx opens it), and a short corridor through the rock to…
 *  - the Shaft: a well 51 m across, from just above the hall's floor down through the crust, its road cut
 *    into its wall as a spiral ledge going down round the Axis Pillar in the middle;
 *  - where the shaft opens through the crust's underside into the Void, the road goes on as a bridge,
 *    railed, on struts from the pillar, spiralling down through the open dark to the Arrival Plaza.
 * Everything is placed by bearing round the axis (0 = the plan's north, clockwise) and true distance from
 * it, at each radius (the axis is a radial line: straight down to the moon's centre).
 */
export const SHAFT_R = 25.5 // m: the shaft's wall from the axis
const ROAD_IN = THROAT.helixR - THROAT.roadW / 2 // inner edge of the road (from the axis)
const ROAD_OUT_VOID = THROAT.helixR + THROAT.roadW / 2
const DECK = 0.9 // deck thickness

const pole = new THREE.Vector3(...POLE),
  north = new THREE.Vector3(...NORTH),
  east = new THREE.Vector3(...EAST)
/** World point at bearing phi (rad), true distance h from the axis, radius r from the centre. */
export function axial(phi: number, h: number, r: number, out = new THREE.Vector3()) {
  const a = h / r
  return out
    .copy(north)
    .multiplyScalar(Math.cos(phi))
    .addScaledVector(east, Math.sin(phi))
    .multiplyScalar(Math.sin(a))
    .addScaledVector(pole, Math.cos(a))
    .normalize()
    .multiplyScalar(r)
    .add(CENTRE)
}

/** A cheap 3D value noise (rock relief). */
function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  const fx = x - ix,
    fy = y - iy,
    fz = z - iz
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz)
  let r = 0
  for (let c = 0; c < 8; c++) {
    const dx = c & 1,
      dy = (c >> 1) & 1,
      dz = (c >> 2) & 1
    r += hash(ix + dx, iy + dy, iz + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w)
  }
  return r
}
const rockN = (p: THREE.Vector3) => vnoise(p.x * 0.3, p.y * 0.3, p.z * 0.3) * 0.7 + vnoise(p.x * 1.3, p.y * 1.3, p.z * 1.3) * 0.3

/** A grid of points (rows × cols) → an indexed surface (rows joined to rows). */
function grid(rows: THREE.Vector3[][], close = false) {
  const n = rows[0].length
  const pos: number[] = [],
    idx: number[] = []
  for (const r of rows) for (const p of r) pos.push(p.x, p.y, p.z)
  for (let a = 0; a < rows.length - 1; a++)
    for (let j = 0; j < n - (close ? 0 : 1); j++) {
      const j1 = (j + 1) % n
      const i0 = a * n + j,
        i1 = a * n + j1,
        i2 = (a + 1) * n + j,
        i3 = (a + 1) * n + j1
      idx.push(i0, i2, i1, i1, i2, i3)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** A box from a to b (its long axis), w wide (along `side`), t thick. */
function beam(a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, up: THREE.Vector3) {
  const len = a.distanceTo(b)
  const g = new THREE.BoxGeometry(w, t, len)
  const z = b.clone().sub(a).normalize()
  const x = new THREE.Vector3().crossVectors(up, z).normalize()
  const y = new THREE.Vector3().crossVectors(z, x)
  g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.clone().lerp(b, 0.5)))
  return g
}

export function buildThroat() {
  const base = caveBase()
  const last = TUBE[TUBE.length - 1]
  const r0 = PLANET_R + base + last[2] // the hall's floor at its end wall (radius)
  const rTop = r0 + 13 // the shaft's roof
  const doorDir = new THREE.Vector3(...dirOfLocal(last[0], last[1]))
  const hDoor = Math.acos(Math.min(1, doorDir.dot(pole))) * r0 // the door's distance from the axis
  const PHI0 = Math.PI // the door's bearing from the axis (it lies behind: the plan's north points onward)
  const grade = THREE.MathUtils.clamp(THROAT.grade, 0.05, 0.2)
  const LAND = 9 // m of level road (the landing) before the spiral starts down
  const L = LAND + (r0 - R_IN) / grade
  const radiusAt = (s: number) => r0 - grade * Math.max(0, s - LAND)
  const phiAt = (s: number) => PHI0 + s / THROAT.helixR
  const sVoid = LAND + (r0 - R_CEIL) / grade // where the road leaves the shaft for the Void

  const tmp = new THREE.Vector3()
  const parts = {
    deck: [] as THREE.BufferGeometry[], // the road (dark metal)
    rock: [] as THREE.BufferGeometry[], // the shaft, its roof, the corridor
    stone: [] as THREE.BufferGeometry[], // the pillar
    metal: [] as THREE.BufferGeometry[], // rails, struts, ribs
    cyan: [] as THREE.BufferGeometry[], // light lines
    amber: [] as THREE.BufferGeometry[], // wall lamps in the shaft
  }
  const solid: THREE.BufferGeometry[] = [] // collider meshes (merged into one trimesh)

  // ── The road: the landing, the ledge round the shaft, the bridge through the Void ──
  {
    const rows: THREE.Vector3[][] = []
    const STEP = 1
    for (let s = 0; s <= L + 1e-6; s += STEP) {
      const r = radiusAt(s),
        phi = phiAt(s)
      const inVoid = s > sVoid
      const hOut = inVoid ? ROAD_OUT_VOID : SHAFT_R + 0.4 // (in the shaft it runs right into the wall)
      const top = (h: number) => axial(phi, h, r)
      const bot = (h: number) => axial(phi, h, r - DECK)
      rows.push([top(ROAD_IN), top(hOut), bot(hOut), bot(ROAD_IN)])
    }
    const g = grid(rows, true)
    parts.deck.push(g)
    solid.push(g)
    // Rails: the inner edge all the way (the drop to the pillar); the outer edge in the Void.
    const rail = (h: number, from: number, to: number) => {
      const rr: THREE.Vector3[][] = []
      for (let s = from; s <= to + 1e-6; s += STEP) {
        const r = radiusAt(s),
          phi = phiAt(s)
        rr.push([axial(phi, h - 0.18, r), axial(phi, h + 0.18, r), axial(phi, h + 0.18, r + 1.1), axial(phi, h - 0.18, r + 1.1)])
      }
      const rg = grid(rr, true)
      parts.metal.push(rg)
      solid.push(rg)
      // a line of light along its top
      const lr: THREE.Vector3[][] = []
      for (let s = from; s <= to + 1e-6; s += STEP) {
        const r = radiusAt(s),
          phi = phiAt(s)
        lr.push([axial(phi, h - 0.06, r + 1.12), axial(phi, h + 0.06, r + 1.12)])
      }
      parts.metal.push(grid(lr))
    }
    rail(ROAD_IN + 0.2, LAND * 0.6, L)
    rail(ROAD_OUT_VOID - 0.2, sVoid, L - 4)
    // Struts from the road's underside to the pillar, every 22° (crossing bands of shadow).
    for (let s = 6; s < L; s += (22 * Math.PI) / 180 * THROAT.helixR) {
      const r = radiusAt(s),
        phi = phiAt(s)
      const a = axial(phi, ROAD_IN + 0.6, r - DECK)
      const b = axial(phi, THROAT.pillarR, r - DECK - 4.5)
      parts.metal.push(beam(a, b, 0.6, 0.9, tmp.copy(a).sub(CENTRE).normalize()))
    }
  }

  // ── The corridor from the door to the shaft (an arch of rock, a deck floor) ──
  {
    const rows: THREE.Vector3[][] = []
    const floor: THREE.Vector3[][] = []
    const SEG = 24,
      HW = 5.6,
      H = 7.5
    for (let h = hDoor - 1; h >= SHAFT_R - 0.5; h -= 0.75) {
      const c = axial(PHI0, h, r0)
      const up = tmp.copy(c).sub(CENTRE).normalize().clone()
      const side = axial(PHI0 + 0.001, h, r0).sub(c).normalize()
      const ring: THREE.Vector3[] = []
      for (let j = 0; j <= SEG; j++) {
        const th = (j / SEG) * Math.PI
        const p = c
          .clone()
          .addScaledVector(side, HW * Math.cos(th))
          .addScaledVector(up, H * Math.pow(Math.sin(th), 0.7) - 0.6)
        p.addScaledVector(side, Math.cos(th) * (rockN(p) - 0.5) * 0.9).addScaledVector(up, Math.sin(th) * (rockN(p) - 0.5) * 0.9)
        ring.push(p)
      }
      rows.push(ring)
      floor.push([c.clone().addScaledVector(side, -HW), c.clone().addScaledVector(side, HW)])
    }
    const g = grid(rows)
    parts.rock.push(g)
    solid.push(g)
    const f = grid(floor)
    parts.deck.push(f)
    solid.push(f)
    // Ribs of dark metal set into the rock — the first sign it was made.
    for (let k = 0; k < rows.length; k += 3) {
      const ring = rows[k]
      for (let j = 0; j < ring.length - 1; j++) parts.metal.push(beam(ring[j], ring[j + 1], 0.35, 0.25, tmp.copy(ring[j]).sub(CENTRE).normalize()))
    }
  }

  // ── The shaft: its wall (open where the corridor comes in), its roof, lamps ──
  {
    const COLS = 160
    const rows: THREE.Vector3[][] = []
    const keep: boolean[][] = []
    for (let r = R_CEIL - 2; r <= rTop + 1e-6; r += 1.5) {
      const ring: THREE.Vector3[] = [],
        ok: boolean[] = []
      for (let j = 0; j < COLS; j++) {
        const phi = (j / COLS) * Math.PI * 2
        const p = axial(phi, SHAFT_R, r)
        const n = rockN(p)
        p.copy(axial(phi, SHAFT_R + 0.2 + n * 1.6 + 0.8 * Math.max(0, Math.sin(r * 0.9 + phi * 6)), r))
        ring.push(p)
        let d = Math.abs(((phi - PHI0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI)
        d *= SHAFT_R
        ok.push(!(d < 5.4 && r > r0 - 1 && r < r0 + 7.2))
      }
      rows.push(ring)
      keep.push(ok)
    }
    // (an indexed surface that skips the corridor's opening)
    const n = COLS
    const pos: number[] = [],
      idx: number[] = []
    for (const ring of rows) for (const p of ring) pos.push(p.x, p.y, p.z)
    for (let a = 0; a < rows.length - 1; a++)
      for (let j = 0; j < n; j++) {
        if (!keep[a][j] || !keep[a + 1][j] || !keep[a][(j + 1) % n] || !keep[a + 1][(j + 1) % n]) continue
        const i0 = a * n + j,
          i1 = a * n + ((j + 1) % n),
          i2 = (a + 1) * n + j,
          i3 = (a + 1) * n + ((j + 1) % n)
        idx.push(i0, i1, i2, i1, i3, i2)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    parts.rock.push(g)
    solid.push(g)
    // The roof: a shallow dome of rock over the shaft.
    const roof: THREE.Vector3[][] = []
    for (let h = 0; h <= SHAFT_R + 1.5; h += 1.5) {
      const ring: THREE.Vector3[] = []
      for (let j = 0; j < 64; j++) ring.push(axial((j / 64) * Math.PI * 2, h, rTop + 3 * (1 - (h / (SHAFT_R + 1.5)) ** 2)))
      roof.push(ring)
    }
    parts.rock.push(grid(roof, true))
    // Lamps on the wall over the road, every 12 m: amber, small.
    for (let s = LAND; s < sVoid; s += 12) {
      const p = axial(phiAt(s), SHAFT_R - 0.2, radiusAt(s) + 3.2)
      const q = axial(phiAt(s), SHAFT_R - 0.2, radiusAt(s) + 3.9)
      parts.amber.push(beam(p, q, 0.5, 0.18, tmp.copy(p).sub(CENTRE).normalize()))
    }
  }

  // ── The Axis Pillar: fluted black stone from the plaza up through the shaft's roof, rings of light ──
  {
    const rows: THREE.Vector3[][] = []
    const FL = 24,
      COLS = FL * 6
    for (let r = R_IN - 2; r <= rTop + 4; r += 2) {
      const ring: THREE.Vector3[] = []
      // (it flares at its foot, into the plaza)
      const flare = 1 + 1.4 * Math.exp(-(r - R_IN) / 3.5)
      for (let j = 0; j < COLS; j++) {
        const phi = (j / COLS) * Math.PI * 2
        const flute = 0.35 * Math.pow(Math.abs(Math.cos((phi * FL) / 2)), 0.6)
        ring.push(axial(phi, (THROAT.pillarR + flute) * flare, r))
      }
      rows.push(ring)
    }
    const g = grid(rows, true)
    parts.stone.push(g)
    solid.push(g)
    for (let r = R_IN + 6; r < rTop; r += 7) {
      const ring: THREE.Vector3[][] = []
      for (const dr of [-0.14, 0.14]) {
        const row: THREE.Vector3[] = []
        for (let j = 0; j < 96; j++) row.push(axial((j / 96) * Math.PI * 2, THROAT.pillarR + 0.45, r + dr))
        ring.push(row)
      }
      parts.cyan.push(grid(ring, true))
    }
  }

  const merge = (list: THREE.BufferGeometry[]) => {
    const flat = list.map((g) => (g.index ? g.toNonIndexed() : g))
    flat.forEach((g) => {
      g.deleteAttribute('uv')
      if (!g.getAttribute('normal')) g.computeVertexNormals()
    })
    const m = mergeGeometries(flat)!
    for (const g of list) g.dispose()
    return m
  }
  const collider = merge(solid.map((g) => g.clone()))
  return {
    r0,
    rTop,
    sVoid,
    L,
    radiusAt,
    phiAt,
    landing: axial(phiAt(L), THROAT.helixR, R_IN),
    deck: merge(parts.deck),
    rock: merge(parts.rock),
    stone: merge(parts.stone),
    metal: merge(parts.metal),
    cyan: merge(parts.cyan),
    amber: merge(parts.amber),
    collider,
  }
}
export type Throat = ReturnType<typeof buildThroat>
