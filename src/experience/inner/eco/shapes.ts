import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { range, vnoise3, type Rng } from './util'

/**
 * The ecosystem's procedural shapes, in a local frame (y up, base at y = 0): tapered tubes, fractured
 * boulders, the alien trees, fungi, crystals, flowers, grass tufts, the ceiling's stalactites and roots.
 * Everything comes back as plain position + normal geometry (non-indexed), ready to merge.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Clean a geometry to position + normal, non-indexed (so everything merges). */
export function plain(g: THREE.BufferGeometry) {
  const n = g.index ? g.toNonIndexed() : g
  for (const a of Object.keys(n.attributes)) if (a !== 'position' && a !== 'normal') n.deleteAttribute(a)
  if (!n.getAttribute('normal')) n.computeVertexNormals()
  if (n !== g) g.dispose()
  return n
}
export function merge(list: THREE.BufferGeometry[]) {
  const m = mergeGeometries(list.map(plain))
  for (const g of list) g.dispose()
  return m!
}

/** A tube along a smooth curve through `pts`, its radius `rf(t)` (t 0…1 along it). */
export function tube(pts: THREE.Vector3[], rf: (t: number) => number, seg: number, radial: number, cap = true) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const fr = curve.computeFrenetFrames(seg, false)
  const pos: number[] = [],
    idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const p = curve.getPointAt(t)
    const N = fr.normals[i],
      B = fr.binormals[i]
    const r = rf(t)
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2
      pos.push(p.x + (N.x * Math.cos(a) + B.x * Math.sin(a)) * r, p.y + (N.y * Math.cos(a) + B.y * Math.sin(a)) * r, p.z + (N.z * Math.cos(a) + B.z * Math.sin(a)) * r)
    }
  }
  for (let i = 0; i < seg; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j,
        b = i * radial + ((j + 1) % radial),
        c = a + radial,
        d = b + radial
      idx.push(a, b, c, b, d, c)
    }
  if (cap) {
    const e = curve.getPointAt(1)
    const ci = pos.length / 3
    pos.push(e.x, e.y, e.z)
    for (let j = 0; j < radial; j++) idx.push(seg * radial + j, seg * radial + ((j + 1) % radial), ci)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

// ── Rock ──
/** A fractured boulder about 2 units across (scale it): noise-displaced, cut by a few fracture planes, its
 * underside flattened (sat in the regolith). Smooth-shaded, the planes still read as broken faces. */
export function rock(rng: Rng, detail = 2, cuts = 3) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const s = rng() * 100
  const planes = Array.from({ length: cuts }, () => {
    const n = V(rng() - 0.5, rng() * 0.9 - 0.2, rng() - 0.5).normalize()
    return { n, d: range(rng, 0.45, 0.8) }
  })
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const k = 1 + (vnoise3(v.x * 1.6 + s, v.y * 1.6, v.z * 1.6) - 0.5) * 0.5 + (vnoise3(v.x * 4 + s, v.y * 4, v.z * 4) - 0.5) * 0.18
    v.multiplyScalar(k)
    for (const pl of planes) {
      const d = v.dot(pl.n)
      if (d > pl.d) v.addScaledVector(pl.n, pl.d - d)
    }
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.25
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

// ── The alien trees ──
export type TreeParts = { bark: THREE.BufferGeometry; frond: THREE.BufferGeometry; lamp: THREE.BufferGeometry; hull: THREE.Vector3[]; h: number }
/** A frond: a long membrane hanging from a point, curling (a strip, both sides drawn). */
function frond(at: THREE.Vector3, dir: THREE.Vector3, len: number, w: number) {
  const pos: number[] = [],
    idx: number[] = []
  const side = new THREE.Vector3().crossVectors(dir, V(0, 1, 0)).normalize()
  const n = 5
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const c = at.clone().addScaledVector(dir, len * t * 0.5).add(V(0, -len * t * t, 0))
    const ww = w * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.08)) * 0.5
    const curl = V(0, ww * 0.4, 0)
    const a = c.clone().addScaledVector(side, ww).add(curl),
      b = c.clone().addScaledVector(side, -ww).add(curl)
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z)
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/**
 * 'lantern': a tall slender trunk, arching branches at the top hung with tendrils that end in dim lamps
 * (the crown glows faintly), membranes along the arms. 'ancient': short, massive, gnarled, wide roots,
 * a broad low crown, few lamps. 'spire': very tall and thin, shelves of growth up the trunk, two lamps.
 */
export function tree(rng: Rng, kind: 'lantern' | 'ancient' | 'spire'): TreeParts {
  const bark: THREE.BufferGeometry[] = [],
    fr: THREE.BufferGeometry[] = [],
    lamp: THREE.BufferGeometry[] = []
  const H = kind === 'lantern' ? range(rng, 16, 24) : kind === 'ancient' ? range(rng, 11, 15) : range(rng, 24, 30)
  const r0 = kind === 'ancient' ? range(rng, 1.4, 1.9) : kind === 'spire' ? range(rng, 0.6, 0.8) : range(rng, 0.75, 1.05)
  const lean = V(rng() - 0.5, 0, rng() - 0.5).multiplyScalar(kind === 'ancient' ? 2.5 : 3)
  const pts: THREE.Vector3[] = []
  const segs = kind === 'ancient' ? 6 : 7
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const wob = kind === 'ancient' ? 0.9 : 0.4
    pts.push(V(lean.x * t * t + (rng() - 0.5) * wob * t, H * t, lean.z * t * t + (rng() - 0.5) * wob * t))
  }
  const top = pts[pts.length - 1]
  bark.push(tube(pts, (t) => r0 * (1 - 0.7 * Math.pow(t, 0.8)) * (1 + 0.6 * Math.exp(-t * 14)), kind === 'ancient' ? 14 : 16, 7, false))
  // buttress roots
  const nr = kind === 'ancient' ? 7 : 5
  for (let i = 0; i < nr; i++) {
    const a = (i / nr) * Math.PI * 2 + rng() * 0.5
    const L = r0 * range(rng, 2.2, kind === 'ancient' ? 4.5 : 3)
    const d = V(Math.cos(a), 0, Math.sin(a))
    bark.push(tube([V(0, r0 * 1.6, 0).addScaledVector(d, r0 * 0.3), V(0, r0 * 0.7, 0).addScaledVector(d, L * 0.55), V(0, -0.2, 0).addScaledVector(d, L), V(0, -0.6, 0).addScaledVector(d, L * 1.15)], (t) => r0 * 0.42 * (1 - 0.8 * t), 5, 5, false))
  }
  // crown
  const nb = kind === 'spire' ? 3 : kind === 'ancient' ? 7 : 6
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rng() * 0.6
    const d = V(Math.cos(a), 0, Math.sin(a))
    const reach = kind === 'ancient' ? range(rng, 6, 9) : kind === 'spire' ? range(rng, 2.5, 3.5) : range(rng, 5, 8)
    const rise = kind === 'ancient' ? range(rng, 0.5, 2) : range(rng, 1.5, 3)
    const base = top.clone().add(V(0, -rng() * 1.5 - (kind === 'ancient' ? 1.5 : 0), 0))
    const b1 = base.clone().addScaledVector(d, reach * 0.4).add(V(0, rise, 0))
    const b2 = base.clone().addScaledVector(d, reach * 0.8).add(V(0, rise * 0.6, 0))
    const end = base.clone().addScaledVector(d, reach).add(V(0, -rise * 0.4, 0))
    bark.push(tube([base, b1, b2, end], (t) => r0 * 0.38 * (1 - 0.75 * t), 8, 5))
    // membranes along the arm
    if (kind !== 'spire') fr.push(frond(b2, d, range(rng, 2.5, 4.5), range(rng, 0.9, 1.6)))
    // tendrils with their lamps
    const nt = kind === 'ancient' ? (rng() < 0.5 ? 1 : 0) : kind === 'spire' ? 1 : 2 + (rng() < 0.4 ? 1 : 0)
    for (let j = 0; j < nt; j++) {
      const o = end.clone().addScaledVector(d, -j * reach * 0.18).add(V((rng() - 0.5) * 0.6, 0, (rng() - 0.5) * 0.6))
      const L = range(rng, 1.8, 5)
      const tip = o.clone().add(V((rng() - 0.5) * 0.8, -L, (rng() - 0.5) * 0.8))
      bark.push(tube([o, o.clone().lerp(tip, 0.5).add(V(0.2, 0, 0.2)), tip], () => 0.05, 4, 3, false))
      const bulb = new THREE.IcosahedronGeometry(0.22, 0)
      bulb.scale(1, 1.6, 1)
      bulb.translate(tip.x, tip.y - 0.25, tip.z)
      lamp.push(bulb)
    }
  }
  if (kind === 'spire') {
    // shelves of growth up the trunk
    for (let i = 0; i < 5; i++) {
      const t = range(rng, 0.3, 0.85)
      const c = new THREE.CatmullRomCurve3(pts).getPointAt(t)
      const sh = new THREE.CylinderGeometry(range(rng, 1.2, 2.2), 0.3, 0.35, 9, 1)
      sh.translate(c.x + (rng() - 0.5) * 0.4, c.y, c.z + (rng() - 0.5) * 0.4)
      fr.push(sh)
    }
    const b = new THREE.IcosahedronGeometry(0.35, 0)
    b.scale(1, 1.8, 1)
    b.translate(top.x, top.y + 0.6, top.z)
    lamp.push(b)
  }
  const hull: THREE.Vector3[] = []
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * Math.PI * 2
    hull.push(V(Math.cos(a) * r0 * 1.1, -0.5, Math.sin(a) * r0 * 1.1), V(Math.cos(a) * r0 * 0.8 + lean.x * 0.04, 6, Math.sin(a) * r0 * 0.8 + lean.z * 0.04))
  }
  return { bark: merge(bark), frond: fr.length ? merge(fr) : new THREE.BufferGeometry(), lamp: lamp.length ? merge(lamp) : new THREE.BufferGeometry(), hull, h: H }
}

// ── Fungi ──
export type FungusParts = { stem: THREE.BufferGeometry; cap: THREE.BufferGeometry; gill: THREE.BufferGeometry; r: number; h: number }
/** A giant fungus: a fibrous stem, a broad cap (its edge torn), faintly lit gills under it. */
export function fungus(rng: Rng, h: number, capR: number): FungusParts {
  const sp: THREE.Vector2[] = []
  const sr = capR * range(rng, 0.12, 0.18)
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    sp.push(new THREE.Vector2(sr * (1 + 1.2 * Math.exp(-t * 6) + 0.15 * Math.sin(t * 9)), h * t - 0.3))
  }
  const stem = new THREE.LatheGeometry(sp, 10)
  const bend = (rng() - 0.5) * 0.12
  // the cap: a dome, its rim drooping
  const cp: THREE.Vector2[] = []
  const dome = capR * range(rng, 0.25, 0.45)
  for (let i = 0; i <= 7; i++) {
    const t = i / 7
    cp.push(new THREE.Vector2(capR * Math.sin((t * Math.PI) / 2), h + dome * Math.cos((t * Math.PI) / 2) - capR * 0.18 * t * t))
  }
  cp.reverse()
  const cap = new THREE.LatheGeometry(cp, 18)
  // gills: a shallow cone under the cap
  const gp = [new THREE.Vector2(capR * 0.98, h - capR * 0.18 + 0.02), new THREE.Vector2(sr * 1.2, h - dome * 0.05)]
  const gill = new THREE.LatheGeometry(gp, 18)
  const pc = cap.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < pc.count; i++) {
    const x = pc.getX(i),
      z = pc.getZ(i)
    const a = Math.atan2(z, x)
    const r = Math.hypot(x, z) / capR
    pc.setY(i, pc.getY(i) - r * r * (vnoise3(Math.cos(a) * 2 + 7, Math.sin(a) * 2, h) - 0.4) * capR * 0.25)
  }
  for (const g of [stem, cap, gill]) {
    const p = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + bend * p.getY(i) * p.getY(i) * 0.3)
    g.computeVertexNormals()
  }
  return { stem: plain(stem), cap: plain(cap), gill: plain(gill), r: sr * 2, h }
}

// ── Crystals ──
/** One crystal: a hexagonal prism with a pyramidal tip, `h` tall, radius `r`, base at the origin, along +y. */
export function crystal(r: number, h: number) {
  const body = new THREE.CylinderGeometry(r * 0.92, r, h * 0.8, 6, 1)
  body.translate(0, h * 0.4, 0)
  const tip = new THREE.CylinderGeometry(0, r * 0.92, h * 0.2, 6, 1)
  tip.translate(0, h * 0.9, 0)
  return merge([body, tip])
}

// ── Flowers and grass ──
/** A translucent-petalled flower: five cupped petals round a small lit pistil, on a thin stem (1 m). */
export function flower() {
  const petals: THREE.BufferGeometry[] = []
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    const pos: number[] = []
    const idx: number[] = []
    for (let s = 0; s <= 3; s++) {
      const t = s / 3
      const w = 0.09 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1))
      const rr = 0.03 + 0.24 * t,
        yy = 1 + 0.18 * t - 0.06 * t * t * 3
      for (const sd of [-1, 1]) {
        const aa = a + (sd * w) / Math.max(0.05, rr)
        pos.push(Math.cos(aa) * rr, yy + 0.04 * Math.abs(sd) * t, Math.sin(aa) * rr)
      }
      if (s < 3) idx.push(s * 2, s * 2 + 2, s * 2 + 1, s * 2 + 1, s * 2 + 2, s * 2 + 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    petals.push(g)
  }
  const stem = new THREE.CylinderGeometry(0.012, 0.02, 1, 4, 1)
  stem.translate(0, 0.5, 0)
  const leaf = new THREE.PlaneGeometry(0.06, 0.3)
  leaf.rotateZ(0.7)
  leaf.translate(0.1, 0.35, 0)
  const pistil = new THREE.IcosahedronGeometry(0.035, 0)
  pistil.translate(0, 1.04, 0)
  return { petals: merge(petals), stem: merge([stem, leaf]), pistil: plain(pistil) }
}
/** A tuft of pale blades (about 0.5 m), its base at the origin. */
export function grassTuft(rng: Rng, n = 5) {
  const pos: number[] = []
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2
    const r = rng() * 0.18
    const bx = Math.cos(a) * r,
      bz = Math.sin(a) * r
    const h = range(rng, 0.35, 0.7)
    const lean = range(rng, 0.1, 0.35)
    const la = rng() * Math.PI * 2
    const dx = Math.cos(la) * lean,
      dz = Math.sin(la) * lean
    const w = 0.035
    const px = -Math.sin(la) * w,
      pz = Math.cos(la) * w
    const m = [bx + dx * 0.35, h * 0.55, bz + dz * 0.35]
    const tip = [bx + dx, h, bz + dz]
    // two quads tapering to a tip: base, mid, tip (3 triangles)
    const b0 = [bx - px, 0, bz - pz],
      b1 = [bx + px, 0, bz + pz]
    const m0 = [m[0] - px * 0.6, m[1], m[2] - pz * 0.6],
      m1 = [m[0] + px * 0.6, m[1], m[2] + pz * 0.6]
    pos.push(...b0, ...b1, ...m1, ...b0, ...m1, ...m0, ...m0, ...m1, ...tip)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  // (normals up-ish, so the tuft lights like a lawn, not like cards)
  const nm = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < nm.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(nm, i)
    v.y = Math.abs(v.y) + 1.2
    v.normalize()
    nm.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

// ── The ceiling ──
/** A stalactite hanging `L` from y = 0 down (base radius `r`), knobbled. */
export function stalactite(rng: Rng, L: number, r: number) {
  const pts: THREE.Vector3[] = []
  const wx = (rng() - 0.5) * L * 0.08,
    wz = (rng() - 0.5) * L * 0.08
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    pts.push(V(wx * t * t, 1.5 - (L + 1.5) * t, wz * t * t))
  }
  const s = rng() * 50
  return tube(pts, (t) => r * Math.pow(1 - t, 1.3) * (0.85 + 0.3 * vnoise3(t * 6 + s, 0, 0)) + 0.03, 7, 6)
}
/** A hanging root: from y = 0 down `L`, a slow curve, thin, with a few side rootlets. */
export function hangingRoot(rng: Rng, L: number, r: number) {
  const list: THREE.BufferGeometry[] = []
  const pts: THREE.Vector3[] = []
  const ax = (rng() - 0.5) * 2,
    az = (rng() - 0.5) * 2
  for (let i = 0; i <= 5; i++) {
    const t = i / 5
    pts.push(V(ax * Math.sin(t * 2.5) + (rng() - 0.5) * 0.4 * t, 1 - (L + 1) * t, az * Math.sin(t * 2.1) + (rng() - 0.5) * 0.4 * t))
  }
  list.push(tube(pts, (t) => r * (1 - 0.8 * t) + 0.015, 9, 4))
  const c = new THREE.CatmullRomCurve3(pts)
  for (let k = 0; k < 2; k++) {
    const t = range(rng, 0.3, 0.8)
    const o = c.getPointAt(t)
    const L2 = range(rng, 0.8, 3)
    const tip = o.clone().add(V((rng() - 0.5) * 1.5, -L2, (rng() - 0.5) * 1.5))
    list.push(tube([o, o.clone().lerp(tip, 0.5).add(V(0.2, 0.1, -0.2)), tip], (tt) => r * 0.3 * (1 - 0.8 * tt) + 0.01, 4, 3, false))
  }
  return merge(list)
}
