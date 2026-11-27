/**
 * The Matron: the mother of what lives down here. An original creature, modelled as one continuous body: muscle,
 * bone and skin are a distance field over her skeleton, meshed finely (about 150,000 triangles) with her weights
 * worked out from the same field, so she bends like flesh. She has no face to speak of: a broad skull-plate, six
 * blind pits, and a maw that opens four ways; a crown of bone; long arms, and a second, small pair folded at her
 * breast; the brood in a translucent sac along her back. 3.5 m standing. +z forward, y up, metres.
 */
export type V = [number, number, number]
export type Bone = { name: string; parent: number; p: V }
const B: [string, string | null, V][] = [
  ['hips', null, [0, 1.72, 0]],
  ['spine1', 'hips', [0, 2.05, 0.03]],
  ['spine2', 'spine1', [0, 2.42, 0.14]],
  ['chest', 'spine2', [0, 2.76, 0.34]],
  ['neck', 'chest', [0, 3.02, 0.62]],
  ['head', 'neck', [0, 3.1, 0.98]],
  ['pUL', 'head', [0.1, 3.1, 1.3]],
  ['pUR', 'head', [-0.1, 3.1, 1.3]],
  ['pLL', 'head', [0.09, 2.98, 1.26]],
  ['pLR', 'head', [-0.09, 2.98, 1.26]],
  ['sac', 'spine2', [0, 2.3, -0.25]],
  ['sac2', 'sac', [0, 1.85, -0.62]],
]
for (const [s, S] of [['L', 1], ['R', -1]] as [string, number][]) {
  B.push(
    ['clav' + s, 'chest', [S * 0.2, 2.9, 0.38]],
    ['arm' + s, 'clav' + s, [S * 0.5, 2.86, 0.32]],
    ['fore' + s, 'arm' + s, [S * 0.82, 2.1, 0.12]],
    ['hand' + s, 'fore' + s, [S * 0.84, 1.2, 0.46]],
    ['f0' + s, 'hand' + s, [S * 0.76, 1.0, 0.56]],
    ['f1' + s, 'hand' + s, [S * 0.86, 0.98, 0.58]],
    ['f2' + s, 'hand' + s, [S * 0.95, 1.0, 0.54]],
    ['th' + s, 'hand' + s, [S * 0.74, 1.12, 0.44]],
    ['sarm' + s, 'spine2', [S * 0.2, 2.5, 0.34]],
    ['sfore' + s, 'sarm' + s, [S * 0.36, 2.22, 0.56]],
    ['shand' + s, 'sfore' + s, [S * 0.14, 2.24, 0.84]],
    ['thigh' + s, 'hips', [S * 0.24, 1.66, 0.0]],
    ['shin' + s, 'thigh' + s, [S * 0.34, 1.12, 0.36]],
    ['meta' + s, 'shin' + s, [S * 0.33, 0.56, -0.2]],
    ['toe' + s, 'meta' + s, [S * 0.34, 0.1, 0.06]],
  )
}
export const BONES: Bone[] = B.map(([name, parent, p]) => ({ name, parent: parent === null ? -1 : B.findIndex((x) => x[0] === parent), p }))
export const boneIx = (n: string) => BONES.findIndex((b) => b.name === n)

// ── Primitives: a rounded cone between two points, flattened if asked ──
export type Prim = { b: number; a: V; c: V; r0: number; r1: number; k: number; flat?: V; hard?: boolean }
const P: Prim[] = []
const at = (n: string): V => BONES[boneIx(n)].p
const add = (bone: string, a: V, c: V, r0: number, r1: number, k = 0.06, flat?: V, hard = false) => P.push({ b: boneIx(bone), a, c, r0, r1, k, flat, hard })
const mix = (a: V, b: V, t: number, o: V = [0, 0, 0]): V => [a[0] + (b[0] - a[0]) * t + o[0], a[1] + (b[1] - a[1]) * t + o[1], a[2] + (b[2] - a[2]) * t + o[2]]
// trunk: a hollow belly under a deep cage
add('hips', [-0.17, 1.7, -0.03], [0.17, 1.7, -0.03], 0.16, 0.16, 0.12)
add('hips', [0, 1.72, -0.06], [0, 1.95, 0], 0.15, 0.105, 0.1)
add('spine1', [0, 1.95, 0], [0, 2.3, 0.1], 0.105, 0.14, 0.12)
add('spine2', [0, 2.28, 0.14], [0, 2.6, 0.28], 0.19, 0.27, 0.14)
add('chest', [0, 2.56, 0.3], [0, 2.88, 0.4], 0.28, 0.24, 0.14)
add('chest', [-0.26, 2.84, 0.34], [0.26, 2.84, 0.34], 0.17, 0.17, 0.14)
add('chest', [0, 2.95, 0.12], [0, 2.7, 0.0], 0.17, 0.12, 0.14)
for (const s of [-1, 1]) {
  add('chest', [s * 0.1, 2.72, 0.56], [s * 0.32, 2.86, 0.42], 0.075, 0.06, 0.07)
  add('chest', [s * 0.3, 2.9, 0.24], [s * 0.16, 2.5, 0.06], 0.09, 0.05, 0.09)
}
// ribs, each a hoop of bone under the skin
for (let i = 0; i < 8; i++) {
  const u = i / 7
  const c: V = [0, 2.34 + u * 0.46, 0.14 + u * 0.22]
  const w = 0.185 + 0.085 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.15))
  for (const s of [-1, 1]) {
    const q: V[] = []
    for (let j = 0; j <= 5; j++) {
      const a = -0.25 + (j / 5) * 2.7
      q.push([c[0] + s * Math.sin(a) * w, c[1] - j * 0.022, c[2] - Math.cos(a) * w * 0.95 + 0.02])
    }
    for (let j = 0; j < 5; j++) add(u > 0.55 ? 'chest' : 'spine2', q[j], q[j + 1], 0.026, 0.02, 0.035)
  }
}
// the spine's blades
for (let i = 0; i < 17; i++) {
  const u = i / 16
  const line: V[] = [[0, 1.72, -0.16], [0, 2.1, -0.06], [0, 2.45, -0.06], [0, 2.82, 0.16], [0, 3.06, 0.5]]
  const f = u * 4
  const j = Math.min(3, Math.floor(f))
  const p = mix(line[j], line[j + 1], f - j)
  const len = 0.06 + 0.13 * Math.sin(Math.PI * u)
  add(u < 0.2 ? 'hips' : u < 0.4 ? 'spine1' : u < 0.66 ? 'spine2' : u < 0.9 ? 'chest' : 'neck', p, [0, p[1] + len * 0.6, p[2] - len], 0.032, 0.006, 0.02, undefined, true)
}
// neck: cords
add('neck', [0, 2.84, 0.4], [0, 3.06, 0.8], 0.15, 0.105, 0.09)
for (const s of [-1, 1]) {
  add('neck', [s * 0.1, 2.86, 0.46], [s * 0.08, 3.04, 0.86], 0.034, 0.026, 0.02)
  add('neck', [s * 0.05, 2.78, 0.56], [s * 0.05, 2.96, 0.9], 0.026, 0.022, 0.02)
}
// head: a broad plate, swept low, cheekbones, the crown
add('head', [0, 3.12, 0.8], [0, 3.13, 1.18], 0.19, 0.16, 0.08, [1.28, 0.82, 1])
add('head', [0, 3.24, 1.16], [0, 3.16, 0.7], 0.07, 0.11, 0.06, undefined, true)
add('head', [-0.18, 3.15, 1.0], [0.18, 3.15, 1.0], 0.1, 0.1, 0.07)
add('head', [0, 3.0, 0.9], [0, 2.98, 1.12], 0.12, 0.1, 0.08)
for (const s of [-1, 1]) {
  add('head', [s * 0.23, 3.1, 0.94], [s * 0.15, 3.02, 1.24], 0.055, 0.034, 0.04, undefined, true)
  add('head', [s * 0.06, 3.24, 1.2], [s * 0.23, 3.2, 0.82], 0.036, 0.045, 0.03, undefined, true)
}
for (let i = -3; i <= 3; i++) {
  // the crown: forked bone, sweeping back
  const a: V = [i * 0.066, 3.24 - Math.abs(i) * 0.024, 0.8]
  const len = [0.52, 0.86, 0.6, 0.98, 0.7, 0.44, 0.74][i + 3]
  const m: V = [i * 0.12, a[1] + len * 0.04 + (i % 2) * 0.03, a[2] - len * 0.5]
  const e: V = [i * 0.2, a[1] - len * 0.2, a[2] - len * 0.92]
  add('head', a, m, 0.05, 0.036, 0.04, undefined, true)
  add('head', m, e, 0.036, 0.005, 0.012, undefined, true)
  add('head', m, [m[0] + Math.sign(i || 1) * 0.04, m[1] + 0.05, m[2] - 0.24], 0.02, 0.003, 0.01, undefined, true)
}
// the maw's four petals
for (const [n, sx, sy] of [['pUL', 1, 1], ['pUR', -1, 1], ['pLL', 1, -1], ['pLR', -1, -1]] as [string, number, number][]) {
  const o = at(n)
  add(n, [o[0] - sx * 0.02, o[1] - sy * 0.01, o[2] - 0.12], [o[0] + sx * 0.005, o[1] - sy * 0.02, o[2] + 0.12], 0.095, 0.074, 0.04)
  add(n, [o[0] + sx * 0.005, o[1] - sy * 0.02, o[2] + 0.1], [o[0] - sx * 0.055, o[1] - sy * 0.055, o[2] + 0.31], 0.07, 0.014, 0.03)
}
// arms
for (const [s, S] of [['L', 1], ['R', -1]] as [string, number][]) {
  const sh = at('arm' + s), el = at('fore' + s), wr = at('hand' + s)
  add('clav' + s, [S * 0.12, 2.88, 0.36], sh, 0.13, 0.115, 0.1)
  add('arm' + s, sh, mix(sh, el, 0.5), 0.12, 0.085, 0.08)
  add('arm' + s, mix(sh, el, 0.28, [0, 0, 0.045]), mix(sh, el, 0.8, [0, 0, 0.02]), 0.07, 0.036, 0.04)
  add('arm' + s, mix(sh, el, 0.5), el, 0.08, 0.062, 0.05)
  add('fore' + s, el, mix(el, wr, 0.45), 0.078, 0.062, 0.05)
  add('fore' + s, mix(el, wr, 0.12, [S * 0.02, 0, -0.02]), mix(el, wr, 0.5), 0.062, 0.03, 0.04)
  add('fore' + s, mix(el, wr, 0.45), wr, 0.048, 0.034, 0.04)
  add('fore' + s, el, [el[0] + S * 0.03, el[1] + 0.1, el[2] - 0.16], 0.04, 0.008, 0.03, undefined, true) // an elbow spur
  add('hand' + s, wr, mix(wr, at('f1' + s), 0.9), 0.04, 0.05, 0.04, [1.2, 1, 0.8])
  for (const f of ['f0', 'f1', 'f2', 'th']) {
    const a = at(f + s)
    const out = (f === 'f0' ? -1 : f === 'f2' ? 1 : f === 'th' ? -1.6 : 0) * S
    const len = f === 'th' ? 0.62 : 1
    const j1: V = [a[0] + out * 0.03, a[1] - 0.17 * len, a[2] + 0.05]
    const j2: V = [a[0] + out * 0.035, a[1] - 0.32 * len, a[2] + 0.04]
    const j3: V = [a[0] + out * 0.03, a[1] - 0.5 * len, a[2] - 0.02]
    add(f + s, mix(wr, a, 0.6), a, 0.026, 0.026, 0.03)
    add(f + s, a, j1, 0.026, 0.022, 0.015)
    add(f + s, j1, j2, 0.024, 0.018, 0.012)
    add(f + s, j2, j3, 0.02, 0.003, 0.008, undefined, true)
  }
  // the small arms
  const a = at('sarm' + s), b = at('sfore' + s), c = at('shand' + s)
  add('sarm' + s, a, b, 0.042, 0.03, 0.05)
  add('sfore' + s, b, c, 0.03, 0.02, 0.03)
  for (let f = -1; f <= 1; f++) {
    const t: V = [c[0] - S * 0.03 + f * 0.035, c[1] - 0.1, c[2] + 0.08]
    add('shand' + s, c, t, 0.016, 0.012, 0.015)
    add('shand' + s, t, [t[0], t[1] - 0.1, t[2] - 0.02], 0.012, 0.002, 0.008, undefined, true)
  }
  // legs: long thighs, a backward hock, a splayed foot
  const hp = at('thigh' + s), kn = at('shin' + s), an = at('meta' + s), to = at('toe' + s)
  add('thigh' + s, hp, mix(hp, kn, 0.5), 0.185, 0.14, 0.1)
  add('thigh' + s, mix(hp, kn, 0.15, [S * 0.04, 0, -0.08]), mix(hp, kn, 0.7, [0, 0, -0.03]), 0.11, 0.055, 0.06)
  add('thigh' + s, mix(hp, kn, 0.5), kn, 0.13, 0.08, 0.06)
  add('shin' + s, kn, mix(kn, an, 0.4), 0.1, 0.092, 0.05)
  add('shin' + s, mix(kn, an, 0.08, [0, -0.03, -0.04]), mix(kn, an, 0.55, [0, -0.01, -0.02]), 0.066, 0.028, 0.04)
  add('shin' + s, mix(kn, an, 0.4), an, 0.084, 0.052, 0.04)
  add('meta' + s, an, to, 0.05, 0.056, 0.04)
  add('meta' + s, an, [an[0], an[1] + 0.06, an[2] - 0.13], 0.032, 0.006, 0.025, undefined, true)
  for (const f of [-1, 0, 1]) {
    const t: V = [to[0] + f * 0.1, 0.045, to[2] + 0.2 - Math.abs(f) * 0.03]
    add('toe' + s, to, t, 0.042, 0.03, 0.03)
    add('toe' + s, t, [t[0] + f * 0.03, 0.012, t[2] + 0.15], 0.026, 0.004, 0.012, undefined, true)
  }
  add('toe' + s, to, [to[0], 0.02, to[2] - 0.14], 0.034, 0.008, 0.02, undefined, true)
}
// the brood sac: lobes of it
for (const [x, y, z, r, b] of [[0, 2.32, -0.22, 0.2, 'sac'], [0.1, 2.12, -0.4, 0.22, 'sac'], [-0.11, 2.02, -0.42, 0.21, 'sac'], [0.02, 1.82, -0.56, 0.24, 'sac2'], [0.1, 1.62, -0.6, 0.18, 'sac2'], [-0.09, 1.6, -0.58, 0.17, 'sac2'], [0, 1.44, -0.62, 0.13, 'sac2']] as [number, number, number, number, string][]) add(b, [x, y, z], [x, y - 0.02, z], r, r, 0.1)
add('sac', [0, 2.4, -0.02], [0, 2.3, -0.2], 0.09, 0.12, 0.1)
// what hangs from her: cords
for (let i = 0; i < 6; i++) {
  const x = (i - 2.5) * 0.07
  add('sac2', [x, 1.5, -0.6], [x * 1.5, 1.02 + (i % 3) * 0.12, -0.66], 0.02, 0.006, 0.02)
}
export const PRIMS = P

function cone(px: number, py: number, pz: number, q: Prim) {
  const [ax, ay, az] = q.a
  let dx = px - ax, dy = py - ay, dz = pz - az
  let bx = q.c[0] - ax, by = q.c[1] - ay, bz = q.c[2] - az
  if (q.flat) {
    dx /= q.flat[0]
    dy /= q.flat[1]
    dz /= q.flat[2]
    bx /= q.flat[0]
    by /= q.flat[1]
    bz /= q.flat[2]
  }
  const l2 = bx * bx + by * by + bz * bz || 1e-9
  const t = Math.min(1, Math.max(0, (dx * bx + dy * by + dz * bz) / l2))
  dx -= bx * t
  dy -= by * t
  dz -= bz * t
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (q.r0 + (q.r1 - q.r0) * t)
}
const h3 = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 873209471)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z)
  const fx = x - ix, fy = y - iy, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v), l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v), w)
}
// six blind pits across the plate
const PITS: V[] = [[0.07, 3.2, 1.29], [-0.07, 3.2, 1.29], [0.145, 3.18, 1.23], [-0.145, 3.18, 1.23], [0.22, 3.14, 1.1], [-0.22, 3.14, 1.1]]
/** The skin of a body of prims: smooth unions, pits pressed in, then fine folds (`fold` m) over it. */
export type BodySpec = { prims: Prim[]; bones: Bone[]; lo: V; hi: V; pits: V[]; pitR: number; fold: [number, number]; look: (bone: string, x: number, y: number, z: number, hard: number, occ: number) => [number, number, number, number] }
function field(x: number, y: number, z: number, list: Prim[], sp: BodySpec) {
  let d = 9
  for (const q of list) {
    const c = cone(x, y, z, q)
    const h = Math.max(0, q.k - Math.abs(d - c)) / q.k
    d = Math.min(d, c) - h * h * q.k * 0.25
  }
  if (d > 0.08) return d
  for (const p of sp.pits) {
    const r = Math.hypot(x - p[0], y - p[1], z - p[2]) - sp.pitR
    d = Math.max(d, -r)
  }
  // skin drawn over sinew: fine folds across the limbs, a coarser unevenness
  return d + (noise(x * 13, y * 13, z * 13) - 0.5) * sp.fold[0] + (noise(x * 34, y * 22, z * 34) - 0.5) * sp.fold[1]
}
export type BodyMesh = { pos: Float32Array; nrm: Int8Array; si: Uint8Array; sw: Uint8Array; look: Uint8Array; idx: Uint32Array }
export type MatronMesh = BodyMesh
const MATRON: BodySpec = {
  prims: P,
  bones: BONES,
  lo: [-1.3, -0.04, -1.0],
  hi: [1.3, 3.85, 1.7],
  pits: PITS,
  pitR: 0.026,
  fold: [0.012, 0.005],
  look: (name, x, y, z, hard, occ) => {
    const inMaw = name[0] === 'p' && z > 1.1 ? Math.max(0, 1 - Math.hypot(x, y - 3.04) / 0.1) : 0
    return [Math.round(hard * 255), Math.round(occ * 255), name.startsWith('sac') ? 255 : 0, Math.round(inMaw * 255)]
  },
}
/** Meshes her (surface nets, `h` m cells): runs in a worker. `look`: hardness (bone), hollow, sac, maw. */
export const meshMatron = (h = 0.0135) => meshBody(MATRON, h)
/** Meshes any body (surface nets, `h` m cells), its weights found from the same prims. */
export function meshBody(sp: BodySpec, h: number): BodyMesh {
  const { lo, hi } = sp
  const N = 16
  const S = h * N
  const pos: number[] = [], nrm: number[] = [], si: number[] = [], sw: number[] = [], look: number[] = [], idx: number[] = []
  const vmap = new Map<string, number>()
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / S))
  const D = N + 2
  const f = new Float32Array(D * D * D)
  const vert = (gx: number, gy: number, gz: number, x: number, y: number, z: number, list: Prim[]) => {
    const key = `${gx},${gy},${gz}`
    const got = vmap.get(key)
    if (got !== undefined) return got
    const e = 0.004
    let nx = field(x + e, y, z, list, sp) - field(x - e, y, z, list, sp), ny = field(x, y + e, z, list, sp) - field(x, y - e, z, list, sp), nz = field(x, y, z + e, list, sp) - field(x, y, z - e, list, sp)
    const l = Math.hypot(nx, ny, nz) || 1
    nx /= l
    ny /= l
    nz /= l
    // whose flesh this is
    const by = new Map<number, number>()
    let dm = 9
    const ds = list.map((q) => cone(x, y, z, q))
    for (const d of ds) dm = Math.min(dm, d)
    let hard = 0, tot = 0
    list.forEach((q, i) => {
      const w = Math.exp(-(ds[i] - dm) / 0.028)
      if (w < 0.01) return
      by.set(q.b, (by.get(q.b) ?? 0) + w)
      tot += w
      if (q.hard) hard += w
    })
    const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const sum = top.reduce((a, b) => a + b[1], 0)
    let left = 255
    for (let i = 0; i < 4; i++) {
      const w = i < top.length ? (i === top.length - 1 ? left : Math.round((top[i][1] / sum) * 255)) : 0
      left -= w
      si.push(top[i]?.[0] ?? 0)
      sw.push(Math.max(0, w))
    }
    const id = pos.length / 3
    pos.push(x, y, z)
    nrm.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0)
    const name = sp.bones[top[0][0]].name
    // (how closed in it is: felt along the normal)
    const occ = Math.min(1, Math.max(0, field(x + nx * 0.07, y + ny * 0.07, z + nz * 0.07, list, sp) / 0.07))
    look.push(...sp.look(name, x, y, z, hard / tot, occ))
    vmap.set(key, id)
    return id
  }
  for (let bz = 0; bz < n[2]; bz++)
    for (let by = 0; by < n[1]; by++)
      for (let bx = 0; bx < n[0]; bx++) {
        const o: V = [lo[0] + bx * S, lo[1] + by * S, lo[2] + bz * S]
        const c: V = [o[0] + S / 2, o[1] + S / 2, o[2] + S / 2]
        const R = S * 0.87 + 0.13
        const list = sp.prims.filter((q) => cone(c[0], c[1], c[2], q) < R * (q.flat ? 1.4 : 1))
        if (!list.length) continue
        let neg = 0
        for (let k = 0; k < D; k++)
          for (let j = 0; j < D; j++)
            for (let i = 0; i < D; i++) {
              const v = field(o[0] + (i - 1) * h, o[1] + (j - 1) * h, o[2] + (k - 1) * h, list, sp)
              f[i + D * (j + D * k)] = v
              if (v < 0) neg++
            }
        if (!neg || neg === f.length) continue
        const C = D - 1
        const s = (i: number, j: number, k: number) => f[i + D * (j + D * k)]
        const cell = (i: number, j: number, k: number) => {
          let m = 0, x = 0, y = 0, z = 0
          const edge = (a0: number, b0: number, c0: number, a1: number, b1: number, c1: number) => {
            const u = s(i + a0, j + b0, k + c0), w = s(i + a1, j + b1, k + c1)
            if (u < 0 === w < 0) return
            const t = u / (u - w)
            x += a0 + (a1 - a0) * t
            y += b0 + (b1 - b0) * t
            z += c0 + (c1 - c0) * t
            m++
          }
          for (let a = 0; a < 2; a++)
            for (let b = 0; b < 2; b++) {
              edge(0, a, b, 1, a, b)
              edge(a, 0, b, a, 1, b)
              edge(a, b, 0, a, b, 1)
            }
          return vert(bx * N + i, by * N + j, bz * N + k, o[0] + (i - 1 + x / m) * h, o[1] + (j - 1 + y / m) * h, o[2] + (k - 1 + z / m) * h, list)
        }
        void C
        for (let k = 1; k <= N; k++)
          for (let j = 1; j <= N; j++)
            for (let i = 1; i <= N; i++) {
              const a = s(i, j, k) < 0
              const quad = (b: boolean, q: () => number[]) => {
                if (a === b) return
                const [p0, p1, p2, p3] = q()
                if (a) idx.push(p0, p1, p2, p0, p2, p3)
                else idx.push(p0, p2, p1, p0, p3, p2)
              }
              quad(s(i + 1, j, k) < 0, () => [cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k)])
              quad(s(i, j + 1, k) < 0, () => [cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1)])
              quad(s(i, j, k + 1) < 0, () => [cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k)])
            }
      }
  return { pos: new Float32Array(pos), nrm: new Int8Array(nrm), si: new Uint8Array(si), sw: new Uint8Array(sw), look: new Uint8Array(look), idx: new Uint32Array(idx) }
}
