import { LAMP_GAP } from './consts'
import { PLANET_CIRCUMFERENCE } from '../../content/scale'

/**
 * THE DEEP — the master layout of the caves under the hidden crater (docs/CAVES.md). Pure math, no three.js:
 * the cave's builder (cave.worker.ts) carves the rock from it, the game places things by it, the tests pin it.
 *
 * The caves sit round the moon's core, in their own level frame: x east, y up, z south, metres, with the
 * origin on the Heart Hall's floor (U0 in world space, 18 m under the moon's centre, so the Heart itself hangs
 * at the very centre). Gravity there is level (world/deep.ts).
 *
 *  - 49 chambers scattered over a ring 115–330 m out from the core, at least ~62 m apart, each joined to its
 *    neighbours by tunnels that never cross (a Gabriel graph), cut back to a maze: a random spanning tree
 *    (every chamber reachable, by one way only) plus about one loop in five, so there are dead ends,
 *    shortcuts and circuits — and three ways only into the Heart Hall.
 *  - The floors rise outward (the outermost chambers ~70 m over the Heart Hall's floor), no tunnel climbing
 *    more than 12° between its ends.
 *  - The Shaft Foot (the arrival: the lift down from the cave's mouth) is the outermost, highest chamber.
 */
const R = PLANET_CIRCUMFERENCE / (2 * Math.PI)
/** The caves' origin in world space (the Heart Hall's floor, under the moon's centre at (0, −R, 0)). */
export const U0: [number, number, number] = [0, -R - 18, 0]

export type ChamberKind = 'heart' | 'arrival' | 'grotto' | 'gallery' | 'crystal' | 'fungal' | 'shaft' | 'ruin' | 'lake' | 'choir' | 'temple' | 'crackfoot' | 'cell'

export interface Chamber {
  id: number
  kind: ChamberKind
  name: string
  /** Centre (m, cave frame) and floor height. */
  x: number
  z: number
  floor: number
  /** Half-extents across (along its own axes, turned by `rot` about y) and the ceiling's height over the floor. */
  rx: number
  rz: number
  h: number
  rot: number
  /** Tunnels leaving it (indices into TUNNELS). */
  links: number[]
}

export interface Tunnel {
  id: number
  a: number
  b: number
  /** The path: points (x, floor, z), from the edge of chamber a to the edge of b. */
  path: [number, number, number][]
  /** Half-width at the floor-ish (m) and the height of its roof over the floor (m). */
  w: number
  h: number
  /** Whether it's part of the maze's spanning tree (false: a loop, a second way round). */
  tree: boolean
}

export interface GlowLight {
  /** Position (cave frame), colour (linear RGB, HDR), range (m). */
  p: [number, number, number]
  c: [number, number, number]
  range: number
}

// ── seeded random (mulberry32): the same caves for everyone, every time ──
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SEED = 0x6d00e5
export const RING = { inner: 115, outer: 330 }
export const CHAMBER_COUNT = 49 // + the Heart Hall = 50
export const MAX_SLOPE = Math.tan((12 * Math.PI) / 180)
export const HEART = { r: 60, h: 50 } // the Heart Hall: ~120 m across, a 50 m dome

const NAMES: Record<ChamberKind, string[]> = {
  heart: ['The Heart'],
  arrival: ['Shaft Foot'],
  grotto: [
    'Low Grotto',
    'Drip Hollow',
    'The Narrows',
    'Basalt Room',
    'Cold Pocket',
    'Ash Grotto',
    'The Elbow',
    'Split Rock',
    'Hush Room',
    'Dust Cellar',
    'The Knot',
    'Grey Vault',
    'Slate Hollow',
    'The Ledges',
    'Quiet Bend',
    'Iron Grotto',
    'Ember Pocket',
    'The Fold',
  ],
  gallery: ['Long Gallery', 'Strata Hall', 'The Causeway', 'Ribbon Gallery', 'Wind Gallery'],
  crystal: ['Glass Garden', 'Prism Vault', 'The Lantern', 'Frost Chapel', 'Shard Hall', 'Blue Cellar', 'Halo Room'],
  fungal: ['Lamp Moss', 'Spore Hollow', 'The Orchard', 'Pale Garden', 'Glow Warren', 'Velvet Room'],
  shaft: ['Chimney', 'The Well', 'Sky Pipe', 'Long Drop'],
  ruin: ['Gate of Marks', 'The Archive', 'Pillar Court', 'The Ledger', 'Signal Room'],
  lake: ['Still Water', 'Black Mirror', 'Cold Lake'],
  choir: ['The Choir', 'Bell Hollow', 'Hum Room'],
  temple: ['Hall of the Maker'],
  crackfoot: ['Crack Foot'],
  cell: ['The Turning', 'Cell of Hands', 'The Quiet Step', 'Low Door', 'The Kneel', 'Ash Cell', 'The Listening', 'Red Cell', 'The Bend', 'Last Door'],
}
// How many of each (the rest are grottoes): 1 arrival + these + grottoes = 49.
const QUOTA: Partial<Record<ChamberKind, number>> = { gallery: 5, crystal: 7, fungal: 6, shaft: 4, ruin: 5, lake: 3, choir: 3 }

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function build() {
  const rand = rng(SEED)
  // ── 1. Where the chambers are: Poisson-disc samples over the ring ──
  const pts: [number, number][] = []
  let spacing = 66
  for (let tries = 0; pts.length < CHAMBER_COUNT; tries++) {
    if (tries > 0 && tries % 4000 === 0) spacing -= 2
    const a = rand() * Math.PI * 2
    const r = Math.sqrt(RING.inner ** 2 + rand() * (RING.outer ** 2 - RING.inner ** 2))
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r
    if (pts.every(([px, pz]) => Math.hypot(px - x, pz - z) >= spacing)) pts.push([x, z])
  }
  // ── 2. Chambers: kinds, sizes ──
  const chambers: Chamber[] = []
  chambers.push({ id: 0, kind: 'heart', name: 'The Heart', x: 0, z: 0, floor: 0, rx: HEART.r, rz: HEART.r, h: HEART.h, rot: 0, links: [] })
  // The arrival: the farthest out.
  let far = 0
  pts.forEach(([x, z], i) => {
    if (Math.hypot(x, z) > Math.hypot(pts[far][0], pts[far][1])) far = i
  })
  const kinds: ChamberKind[] = []
  for (const [k, n] of Object.entries(QUOTA)) for (let i = 0; i < n!; i++) kinds.push(k as ChamberKind)
  while (kinds.length < CHAMBER_COUNT - 1) kinds.push('grotto')
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
  }
  const used: Record<string, number> = {}
  pts.forEach(([x, z], i) => {
    const kind: ChamberKind = i === far ? 'arrival' : kinds.pop()!
    const n = used[kind] ?? 0
    used[kind] = n + 1
    const name = NAMES[kind][n % NAMES[kind].length]
    let rx = 13 + rand() * 9,
      rz = 13 + rand() * 9,
      h = 11 + rand() * 7
    if (kind === 'gallery') {
      rx = 24 + rand() * 4
      rz = 11 + rand() * 3
      h = 13 + rand() * 4
    }
    if (kind === 'shaft') {
      rx = rz = 12 + rand() * 3
      h = 34 + rand() * 10
    }
    if (kind === 'arrival') {
      rx = rz = 18
      h = 22
    }
    if (kind === 'crystal' || kind === 'choir') {
      rx *= 1.15
      rz *= 1.15
      h += 6
    }
    if (kind === 'lake') {
      rx = 22 + rand() * 3
      rz = 18 + rand() * 3
    }
    if (kind === 'ruin') {
      rx = 20 + rand() * 3
      rz = 20 + rand() * 3
      h = 18
    }
    chambers.push({ id: chambers.length, kind, name, x, z, floor: 0, rx, rz, h, rot: rand() * Math.PI, links: [] })
  })
  const reach = (c: Chamber) => Math.max(c.rx, c.rz)
  const inner = (c: Chamber) => Math.min(c.rx, c.rz)
  // ── 3. Candidate tunnels: the Gabriel graph (no two cross; none passes another chamber's centre) ──
  type Edge = { a: number; b: number; len: number }
  const edges: Edge[] = []
  for (let i = 1; i < chambers.length; i++)
    for (let j = i + 1; j < chambers.length; j++) {
      const A = chambers[i],
        B = chambers[j]
      const mx = (A.x + B.x) / 2,
        mz = (A.z + B.z) / 2
      const r2 = ((A.x - B.x) ** 2 + (A.z - B.z) ** 2) / 4
      let ok = true
      for (let k = 1; k < chambers.length && ok; k++) {
        if (k === i || k === j) continue
        const C = chambers[k]
        // (with a margin: the circle must be clear of the other chamber's body, not just its centre)
        if ((C.x - mx) ** 2 + (C.z - mz) ** 2 < r2 + reach(C) ** 2) ok = false
      }
      const len = Math.hypot(A.x - B.x, A.z - B.z)
      if (ok && len < 140) edges.push({ a: i, b: j, len })
    }
  // ── 4. The maze: a random spanning tree (Kruskal over shuffled edges) plus some loops ──
  const parent = chambers.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const order = edges.map((e) => ({ e, k: rand() + e.len / 400 })).sort((p, q) => p.k - q.k)
  const chosen: { e: Edge; tree: boolean }[] = []
  const rest: Edge[] = []
  for (const { e } of order) {
    const ra = find(e.a),
      rb = find(e.b)
    if (ra !== rb) {
      parent[ra] = rb
      chosen.push({ e, tree: true })
    } else rest.push(e)
  }
  for (const e of rest) if (rand() < 0.22) chosen.push({ e, tree: false })
  // The three ways into the Heart: from the innermost chambers, spread round it (≥ 90° apart).
  const byIn = chambers
    .slice(1)
    .filter((c) => c.kind !== 'arrival')
    .sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z))
  const gates: Chamber[] = []
  // (a way in must run clear: past no other chamber, across no other tunnel)
  const cross = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number) => {
    const o = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px))
    return o(ax, az, bx, bz, cx, cz) !== o(ax, az, bx, bz, dx, dz) && o(cx, cz, dx, dz, ax, az) !== o(cx, cz, dx, dz, bx, bz)
  }
  const clear = (c: Chamber) => {
    const L = Math.hypot(c.x, c.z)
    for (const o of chambers) {
      if (o.id === 0 || o.id === c.id) continue
      const k = Math.max(0, Math.min(1, (o.x * c.x + o.z * c.z) / (L * L)))
      if (Math.hypot(o.x - c.x * k, o.z - c.z * k) < reach(o) + 10) return false
    }
    for (const { e } of chosen) {
      if (e.a === c.id || e.b === c.id) continue
      const A = chambers[e.a],
        B = chambers[e.b]
      if (cross(0, 0, c.x, c.z, A.x, A.z, B.x, B.z)) return false
    }
    return true
  }
  for (const c of byIn) {
    if (gates.length === 3) break
    const a = Math.atan2(c.z, c.x)
    if (gates.every((g) => Math.abs(((Math.atan2(g.z, g.x) - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > (Math.PI * 4) / 9) && clear(c)) gates.push(c)
  }
  for (const g of gates) chosen.push({ e: { a: 0, b: g.id, len: Math.hypot(g.x, g.z) }, tree: true })
  // ── 5. Floors: rising outward, no tunnel steeper than MAX_SLOPE (relaxed until every edge holds) ──
  for (const c of chambers) {
    if (c.kind === 'heart') continue
    const t = (Math.hypot(c.x, c.z) - RING.inner) / (RING.outer - RING.inner)
    c.floor = 14 + 58 * smooth(0, 1, t) + (rand() - 0.5) * 10
  }
  const edgeRun = (A: Chamber, B: Chamber) => Math.max(8, Math.hypot(A.x - B.x, A.z - B.z) - 0.75 * (endR(A) + endR(B)))
  const endR = (c: Chamber) => (c.kind === 'heart' ? HEART.r * 0.92 : inner(c) * 0.9)
  for (let pass = 0; pass < 200; pass++) {
    let moved = false
    for (const { e } of chosen) {
      const A = chambers[e.a],
        B = chambers[e.b]
      const rise = MAX_SLOPE * edgeRun(A, B)
      if (A.kind !== 'heart' && A.floor > B.floor + rise + 1e-6) {
        A.floor = B.floor + rise
        moved = true
      }
      if (B.kind !== 'heart' && B.floor > A.floor + rise + 1e-6) {
        B.floor = A.floor + rise
        moved = true
      }
    }
    if (!moved) break
  }
  // ── 6. Tunnels' paths: from edge to edge, with a gentle swing to one side ──
  const tunnels: Tunnel[] = chosen.map(({ e, tree }, id) => {
    const A = chambers[e.a],
      B = chambers[e.b]
    const dx = B.x - A.x,
      dz = B.z - A.z
    const d = Math.hypot(dx, dz)
    const ux = dx / d,
      uz = dz / d
    const ra = endR(A),
      rb = endR(B)
    const sx = A.x + ux * ra * 0.75,
      sz = A.z + uz * ra * 0.75
    const ex = B.x - ux * rb * 0.75,
      ez = B.z - uz * rb * 0.75
    const swing = (rand() - 0.5) * Math.min(14, d * 0.16)
    const path: [number, number, number][] = []
    const N = 6
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const off = swing * Math.sin(Math.PI * t)
      // (flat for a little at each end, so it meets the chamber's floor level)
      const ft = smooth(0.08, 0.92, t)
      path.push([sx + (ex - sx) * t - uz * off, A.floor + (B.floor - A.floor) * ft, sz + (ez - sz) * t + ux * off])
    }
    const heartWay = A.kind === 'heart' || B.kind === 'heart'
    const w = heartWay ? 6.5 : 4.6 + rand() * 1.4
    const h = heartWay ? 9 : 6.2 + rand() * 1.6
    A.links.push(id)
    B.links.push(id)
    return { id, a: e.a, b: e.b, path, w, h, tree }
  })
  return { chambers, tunnels, gates: gates.map((g) => g.id) }
}

const BUILT = build()

/**
 * The mini workers' temple (docs/MINI-WORKERS.md section 6), past the Deep's ring toward the Crack: the Crack Foot
 * (where the Crack's way down from the surface comes in), a maze of ten small cells in two rows, and the Hall of the
 * Maker (~90 m across, a 48 m dome: the owner's hologram stands in it). A long tunnel joins the Hall to the Deep's
 * nearest chamber (section 8): drive from one to the other, no lift. Laid out after the Deep and with its own seed,
 * so the Deep stays as it was.
 */
export const TEMPLE = { r: 420, hallR: 42, hallH: 48 }
function addTemple(B: ReturnType<typeof build>) {
  const rand = rng(SEED ^ 0x7e3c)
  const { chambers, tunnels } = B
  // under the Crack (chart −90, 450: content/villages.ts), seen from the core
  const th = Math.atan2(450, -90)
  const at = (r: number, a: number) => [Math.cos(th + a) * r, Math.sin(th + a) * r] as const
  // the Deep's chamber nearest the Hall's place: the tunnel's far end; the temple's floors at its level
  const [hx, hz] = at(TEMPLE.r, 0)
  const near = chambers.filter((c) => c.kind !== 'heart' && c.kind !== 'arrival').sort((a, b) => Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz))[0]
  const floor = near.floor
  const add = (kind: ChamberKind, x: number, z: number, rx: number, rz: number, h: number, name: string) => {
    const c: Chamber = { id: chambers.length, kind, name, x, z, floor, rx, rz, h, rot: rand() * Math.PI, links: [] }
    chambers.push(c)
    return c
  }
  const hall = add('temple', hx, hz, TEMPLE.hallR, TEMPLE.hallR, TEMPLE.hallH, 'Hall of the Maker')
  hall.rot = 0
  // the cells: two rows (r 392 and 452), five along, starting 0.17 rad round from the Hall
  const cells: Chamber[][] = [[], []]
  let n = 0
  for (let col = 0; col < 5; col++)
    for (let row = 0; row < 2; row++) {
      const [x, z] = at(row ? 452 : 392, 0.18 + col * 0.15)
      cells[row].push(add('cell', x, z, 9 + rand() * 2, 9 + rand() * 2, 9 + rand() * 2, NAMES.cell[n++]))
    }
  const [fx, fz] = at(422, 0.18 + 4 * 0.15 + 0.17)
  const foot = add('crackfoot', fx, fz, 16, 16, 22, 'Crack Foot')
  foot.rot = 0
  const link = (A: Chamber, B: Chamber, w: number, h: number, tree: boolean) => {
    const endR = (c: Chamber) => Math.min(c.rx, c.rz) * 0.9
    const dx = B.x - A.x,
      dz = B.z - A.z
    const d = Math.hypot(dx, dz)
    const ux = dx / d,
      uz = dz / d
    const sx = A.x + ux * endR(A) * 0.75,
      sz = A.z + uz * endR(A) * 0.75
    const ex = B.x - ux * endR(B) * 0.75,
      ez = B.z - uz * endR(B) * 0.75
    const swing = (rand() - 0.5) * Math.min(10, d * 0.12)
    const path: [number, number, number][] = []
    const N = Math.max(6, Math.ceil(d / 22))
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const off = swing * Math.sin(Math.PI * t)
      const ft = smooth(0.08, 0.92, t)
      path.push([sx + (ex - sx) * t - uz * off, A.floor + (B.floor - A.floor) * ft, sz + (ez - sz) * t + ux * off])
    }
    const id = tunnels.length
    tunnels.push({ id, a: A.id, b: B.id, path, w, h, tree })
    A.links.push(id)
    B.links.push(id)
  }
  // the maze over the 2×5 grid: a random spanning tree (depth first), and one loop
  const key = (r: number, c: number) => r * 5 + c
  const seen = new Set<number>([key(0, 4)])
  const stack: [number, number][] = [[0, 4]]
  const used = new Set<string>()
  while (stack.length) {
    const [r, c] = stack[stack.length - 1]
    const nb = ([[r, c - 1], [r, c + 1], [1 - r, c]] as [number, number][]).filter(([rr, cc]) => cc >= 0 && cc < 5 && !seen.has(key(rr, cc)))
    if (!nb.length) {
      stack.pop()
      continue
    }
    const [rr, cc] = nb[Math.floor(rand() * nb.length)]
    seen.add(key(rr, cc))
    used.add(key(r, c) + ':' + key(rr, cc))
    link(cells[r][c], cells[rr][cc], 4.3, 6.4, true)
    stack.push([rr, cc])
  }
  for (let c = 0; c < 4; c++)
    if (!used.has(key(1, c) + ':' + key(1, c + 1)) && !used.has(key(1, c + 1) + ':' + key(1, c))) {
      link(cells[1][c], cells[1][c + 1], 4.3, 6.4, false)
      break
    }
  link(foot, cells[0][4], 5.2, 8, true)
  link(cells[0][0], hall, 5.5, 9, true)
  // and the long way through to the Deep (driveable: wide, level)
  link(hall, near, 6, 9, true)
  return { foot, hall, near, cells: [...cells[0], ...cells[1]] }
}
const TEMPLE_BUILT = addTemple(BUILT)
export const CHAMBERS: readonly Chamber[] = BUILT.chambers
export const TUNNELS: readonly Tunnel[] = BUILT.tunnels
/** The chambers with a tunnel into the Heart Hall. */
export const HEART_GATES: readonly number[] = BUILT.gates
export const ARRIVAL: Chamber = CHAMBERS.find((c) => c.kind === 'arrival')!
/** The temple's chambers (addTemple): the Crack Foot, the Hall of the Maker, the cells, and the Deep's chamber the
 * long tunnel reaches. */
export const CRACK_FOOT: Chamber = TEMPLE_BUILT.foot
export const HALL: Chamber = TEMPLE_BUILT.hall
export const CELLS: readonly Chamber[] = TEMPLE_BUILT.cells
export const TEMPLE_DOOR: Chamber = TEMPLE_BUILT.near
/** Whether a chamber is the temple's (not the Deep's maze: the keystones and its tests leave them out). */
export const isTemple = (c: Chamber) => c.kind === 'temple' || c.kind === 'crackfoot' || c.kind === 'cell'
/** Where the Crack's way down sets down in the Crack Foot (cave frame). */
export const CRACK_PAD = { x: CRACK_FOOT.x, y: CRACK_FOOT.floor, z: CRACK_FOOT.z, r: 5 }

/** Where the lift comes down in the Shaft Foot (cave frame): its pad, on the floor at the chamber's centre. */
export const LIFT_PAD = { x: ARRIVAL.x, y: ARRIVAL.floor, z: ARRIVAL.z, r: 5 }

/** A Moon-myth set (cave/MythSets.tsx, content/moonMyths.ts): which chamber, which myth, where (cave frame, on the
 * floor) and its yaw (its own +z faces the chamber's middle). */
export interface MythSite {
  chamber: number
  myth: number
  x: number
  z: number
  yaw: number
}
export const MYTH_COUNT = 11
/** How far round a set's centre its pieces reach (m): the rock's own clutter keeps out (build.ts). */
export const MYTH_R = 5.5
/** The direction (rad) from a chamber's middle farthest from all its ways in, and how far its wall is that way (m). */
function clearWay(c: Chamber): [number, number] {
  const ends = c.links.map((t) => {
    const T = TUNNELS[t]
    const e = T.a === c.id ? T.path[0] : T.path[T.path.length - 1]
    return Math.atan2(e[2] - c.z, e[0] - c.x)
  })
  let best = 0,
    score = -1
  for (let i = 0; i < 48; i++) {
    const th = (i / 48) * Math.PI * 2
    let m = Math.PI
    for (const e of ends) m = Math.min(m, Math.abs(((th - e + 3 * Math.PI) % (2 * Math.PI)) - Math.PI))
    if (m > score + 1e-9) {
      score = m
      best = th
    }
  }
  return [best, 1 / Math.hypot(Math.cos(best - c.rot) / c.rx, Math.sin(best - c.rot) / c.rz)]
}
/** The first expedition's camp, by the lift's pad (MythSets.tsx sets it out): clear of the pad and the ways in. */
export const CAMP = (() => {
  const c = ARRIVAL
  const [a, r] = clearWay(c)
  const off = Math.max(LIFT_PAD.r + 3.6, r - 4.5)
  return { chamber: c.id, x: c.x + Math.cos(a) * off, z: c.z + Math.sin(a) * off, yaw: Math.atan2(-Math.cos(a), -Math.sin(a)) }
})()
/**
 * One set to a chamber (not the Heart, not the lift's): on the floor between its ways in, as far as can be from
 * them all, facing the middle, so the way through stays clear. The myths go round in order of the chambers' nearness
 * to the lift (through the tunnels), so the first ones met are all different.
 */
export const MYTH_SITES: readonly MythSite[] = (() => {
  const dist = new Map<number, number>([[ARRIVAL.id, 0]])
  const q = [ARRIVAL.id]
  while (q.length) {
    const a = q.shift()!
    for (const t of CHAMBERS[a].links) {
      const b = TUNNELS[t].a === a ? TUNNELS[t].b : TUNNELS[t].a
      if (!dist.has(b)) {
        dist.set(b, dist.get(a)! + 1)
        q.push(b)
      }
    }
  }
  const list = CHAMBERS.filter((c) => c.kind !== 'heart' && c.kind !== 'arrival' && !isTemple(c)).sort(
    (a, b) => (dist.get(a.id) ?? 99) - (dist.get(b.id) ?? 99) || a.id - b.id,
  )
  return list.map((c, k) => {
    const [best, r] = clearWay(c)
    const off = Math.max(0.35 * r, Math.min(0.55 * r, r - 6.5))
    return {
      chamber: c.id,
      myth: k % MYTH_COUNT,
      x: c.x + Math.cos(best) * off,
      z: c.z + Math.sin(best) * off,
      yaw: Math.atan2(-Math.cos(best), -Math.sin(best)),
    }
  })
})()
/** A set's own frame (x across, z toward the middle) to the cave's. */
export function mythLocal(s: { x: number; z: number; yaw: number }, x: number, z: number): [number, number] {
  const c = Math.cos(s.yaw),
    n = Math.sin(s.yaw)
  return [s.x + x * c + z * n, s.z - x * n + z * c]
}
/** Each set's work lamp, high at its front left (MythSets.tsx draws it). */
export const MYTH_LAMP: [number, number, number] = [-3.4, 3.6, 3.2]

/** The glow lights of the caves (crystals, lamp moss, the old marks, the Heart): baked into the rock's colour. */
/** The lift's lamps' light (baked: the caves' shaft, and the shaft under the mouth alike). */
export const LAMP_COL: [number, number, number] = [0.9, 0.55, 0.2]
export const LAMP_RANGE = 8
export const GLOWS: readonly GlowLight[] = (() => {
  const rand = rng(SEED ^ 0x51ab)
  const out: GlowLight[] = []
  const at = (c: Chamber, f: number, y: number) => {
    const a = rand() * Math.PI * 2
    return [c.x + Math.cos(a) * c.rx * f, c.floor + y, c.z + Math.sin(a) * c.rz * f] as [number, number, number]
  }
  for (const c of CHAMBERS) {
    switch (c.kind) {
      case 'heart':
        out.push({ p: [0, 18, 0], c: [0.5, 0.62, 0.42], range: 150 }) // (the Heart: a pale chartreuse, not a green wash)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2
          out.push({ p: [Math.cos(a) * 40, 2, Math.sin(a) * 40], c: [0.12, 0.32, 0.45], range: 22 }) // (the machine's cold light at the hall's rim)
        }
        break
      case 'arrival':
        out.push({ p: [c.x, c.floor + 3, c.z], c: [2.2, 1.4, 0.6], range: 26 }) // (our lamps: amber)
        // the lift's lamp rings up its shaft (cave/LiftShaft.tsx draws them; LAMP_GAP apart)
        for (let k = 1; k <= 8; k++) out.push({ p: [c.x, c.floor + k * LAMP_GAP, c.z], c: LAMP_COL, range: LAMP_RANGE })
        break
      case 'crystal':
        for (let i = 0; i < 3; i++) out.push({ p: at(c, 0.7, 2 + rand() * 6), c: [0.35, 1.1, 2.2], range: 18 })
        break
      case 'fungal':
        for (let i = 0; i < 3; i++) out.push({ p: at(c, 0.75, 1), c: [0.2, 1.4, 1.0], range: 14 })
        break
      case 'ruin':
        out.push({ p: [c.x, c.floor + 4, c.z], c: [0.9, 1.8, 0.35], range: 22 })
        break
      case 'lake':
        out.push({ p: [c.x, c.floor + 0.5, c.z], c: [0.2, 0.6, 1.6], range: 22 })
        break
      case 'choir':
        out.push({ p: [c.x, c.floor + c.h * 0.6, c.z], c: [1.2, 0.5, 1.6], range: 20 })
        break
      case 'temple':
        // the Hall: a low red from the floor's rim, the hologram's cold light from the middle (HoloMachine-like)
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2
          out.push({ p: [c.x + Math.cos(a) * c.rx * 0.82, c.floor + 1.2, c.z + Math.sin(a) * c.rz * 0.82], c: [2.4, 0.25, 0.12], range: 20 })
        }
        out.push({ p: [c.x, c.floor + 30, c.z], c: [0.1, 0.17, 0.27], range: 60 })
        break
      case 'crackfoot':
        out.push({ p: [c.x, c.floor + 3, c.z], c: [1.8, 0.3, 0.15], range: 24 })
        for (let k = 1; k <= 8; k++) out.push({ p: [c.x, c.floor + k * LAMP_GAP, c.z], c: [0.9, 0.18, 0.1], range: LAMP_RANGE })
        break
      case 'cell':
        // a candle-red glow low in each cell (the minis' lamps, left burning)
        out.push({ p: at(c, 0.5, 0.8), c: [1.4, 0.22, 0.1], range: 12 })
        break
      case 'shaft':
        // (a smoulder low in the shaft's throat — no light from above: nothing down here sees the Sun)
        out.push({ p: [c.x, c.floor + 1.5, c.z], c: [1.6, 0.45, 0.12], range: 24 })
        break
      default:
        if (rand() < 0.4) out.push({ p: at(c, 0.8, 1.5), c: [0.3, 0.8, 1.4], range: 10 }) // (a lone crystal)
    }
  }
  // the camp's lamp and the myth sets' work lamps: a plain warm white
  {
    const [x, z] = mythLocal(CAMP, 1.6, -1.4)
    out.push({ p: [x, ARRIVAL.floor + 2.4, z], c: [0.7, 0.58, 0.45], range: 12 })
  }
  for (const m of MYTH_SITES) {
    const [x, z] = mythLocal(m, MYTH_LAMP[0], MYTH_LAMP[2])
    out.push({ p: [x, CHAMBERS[m.chamber].floor + MYTH_LAMP[1], z], c: [1.5, 1.2, 0.9], range: 16 })
  }
  return out
})()

/** Distance (m, across) from (x, z) to the nearest tunnel's centre line, and that tunnel's half-width. */
export function nearestTunnel(x: number, z: number) {
  let best = Infinity,
    w = 0
  for (const t of TUNNELS)
    for (let i = 0; i < t.path.length - 1; i++) {
      const a = t.path[i],
        b = t.path[i + 1]
      const vx = b[0] - a[0],
        vz = b[2] - a[2]
      const k = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[2]) * vz) / (vx * vx + vz * vz)))
      const d = Math.hypot(x - a[0] - vx * k, z - a[2] - vz * k)
      if (d < best) {
        best = d
        w = t.w
      }
    }
  return { d: best, w }
}

/** The chamber (x, y, z) (cave frame) is in, or null (a tunnel, or the rock). */
export function chamberAt(x: number, y: number, z: number): Chamber | null {
  for (const c of CHAMBERS) {
    const dx = x - c.x,
      dz = z - c.z
    const cs = Math.cos(c.rot),
      sn = Math.sin(c.rot)
    const u = (dx * cs + dz * sn) / c.rx,
      v = (-dx * sn + dz * cs) / c.rz
    if (u * u + v * v < 1 && y > c.floor - 3 && y < c.floor + c.h + 2) return c
  }
  return null
}
