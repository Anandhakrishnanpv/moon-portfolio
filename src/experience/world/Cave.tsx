import { hunt } from './hunt'
import { SurfaceOnly } from '../inner/SurfaceOnly'
import { createTerrainMaterial } from '../terrain/terrainMaterial'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { BallCollider, ConvexHullCollider, CylinderCollider, RigidBody, TrimeshCollider, type RapierRigidBody } from '@react-three/rapier'
import { AutoColliders } from '../physics/AutoColliders'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, groundPoint, PLANET_R } from './planet'
import { caveBase, heightAtDir } from '../terrain/heightfield'
import { buildFacility } from './caveFacility'
import { CREATURE_AT, HALL, dirOfLocal, insideOnTube, localOf, MOUTH, nearestOnTube, TUBE, tubeSegments } from './cavePlace'
import { ALIEN_GLOW, cinema } from './cinema'
import { setPhase, story } from './story'
import { roverControl } from '../rover/roverControl'
import type { RoverPose } from '../rover/pose'
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'
import { createWatcher } from './creature'
import { buildEvidence } from './caveEvidence'

/**
 * The cave (world/cavePlace.ts lays it out). From outside: a dark mouth low in the crater's north wall
 * under a lip of rock, boulders fallen round it — nothing else; the passage runs under the ground, whose
 * surface over it is drawn uncut (the terrain cuts its slot only at the mouth: world/cavePlace.ts). Inside: a
 * lava tube's rock, winding down, pinching once, opening into a chamber where it ends.
 *
 * In the dark the headlamp comes on (one spot light, always in the scene so turning it on compiles
 * nothing), dust hangs in its beam, and from the chamber two eyes catch the light. What stands there is
 * the end of the passage (the encounter and the hallucination: story.ts).
 */

// ── Deterministic noise for the rock ──
const h3 = (x: number, y: number, z: number) => {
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
  const L = (a: number, b: number, t: number) => a + (b - a) * t
  return L(
    L(L(h3(ix, iy, iz), h3(ix + 1, iy, iz), u), L(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), u), v),
    L(L(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), u), L(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  )
}
const fbm = (x: number, y: number, z: number) => vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.17

const LAST = TUBE.length - 1
/** The path at fractional index i: e, s, half-width, height (Catmull-Rom), floor (linear, as the slot's). */
function pathAt(i: number) {
  const k = Math.max(0, Math.min(LAST - 1e-4, i))
  const j = Math.floor(k),
    t = k - j
  const P = (n: number) => TUBE[Math.max(0, Math.min(LAST, n))]
  const out = [0, 0, 0, 0, 0]
  for (let c = 0; c < 5; c++) {
    const p0 = P(j - 1)[c],
      p1 = P(j)[c],
      p2 = P(j + 1)[c],
      p3 = P(j + 2)[c]
    out[c] = 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  }
  return { e: out[0], s: out[1], w: out[3], h: out[4], floor: P(j)[2] + (P(j + 1)[2] - P(j)[2]) * t }
}
/** World point at crater-local (e, s), `h` m above the datum, and the up there. */
function worldAt(e: number, s: number, h: number) {
  const [dx, dy, dz] = dirOfLocal(e, s)
  const up = new THREE.Vector3(dx, dy, dz)
  return {
    p: up
      .clone()
      .multiplyScalar(PLANET_R + h)
      .add(CENTRE),
    up,
  }
}
/** The ground as it was, before the slot (m above the datum). */
const naturalAt = (e: number, s: number) => {
  const [dx, dy, dz] = dirOfLocal(e, s)
  return heightAtDir(dx, dy, dz, 0.25, false)
}
/** A frame along the path at i: the floor's centre point, up, along, across. */
function frameAt(i: number) {
  const q = pathAt(i),
    q2 = pathAt(Math.min(LAST, i + 0.02)),
    q1 = pathAt(Math.max(0, i - 0.02))
  const base = caveBase()
  const a = worldAt(q.e, q.s, base + q.floor)
  const along = worldAt(q2.e, q2.s, base + q.floor).p.sub(worldAt(q1.e, q1.s, base + q.floor).p)
  along.addScaledVector(a.up, -along.dot(a.up)).normalize()
  const side = new THREE.Vector3().crossVectors(along, a.up).normalize()
  return { q, p: a.p, up: a.up, along, side }
}

type Ring = THREE.Vector3[]
/** Rings → an indexed strip (each ring the same count). */
function stripGeometry(rings: Ring[]) {
  const pos: number[] = [],
    idx: number[] = []
  const n = rings[0].length
  for (const r of rings) for (const p of r) pos.push(p.x, p.y, p.z)
  for (let a = 0; a < rings.length - 1; a++)
    for (let j = 0; j < n - 1; j++) {
      const i0 = a * n + j,
        i1 = i0 + 1,
        i2 = i0 + n,
        i3 = i2 + 1
      idx.push(i0, i2, i1, i1, i2, i3)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const rockDisp = (p: THREE.Vector3, k: number) =>
  (fbm(p.x * 0.35, p.y * 0.35, p.z * 0.35) - 0.5) * 1.3 * k + (fbm(p.x * 1.7, p.y * 1.7, p.z * 1.7) - 0.5) * 0.35 * k

function buildCave() {
  const SEG = 48
  const base = caveBase()
  // ── The passage: the arch of rock from the mouth to the end wall, then a dome closing it ──
  const tube: Ring[] = []
  const steps = 260
  const arch = (f: ReturnType<typeof frameAt>, wS: number, hS: number, fwd: number) => {
    const ring: Ring = []
    for (let j = 0; j <= SEG; j++) {
      const th = -0.28 + (j / SEG) * (Math.PI + 0.56)
      const sn = Math.sin(th)
      const x = f.q.w * wS * Math.cos(th) * (1 + 0.07 * Math.sin(th * 3 + f.q.s))
      const y = f.q.h * hS * Math.sign(sn) * Math.pow(Math.abs(sn), 0.75)
      const p = f.p.clone().addScaledVector(f.side, x).addScaledVector(f.up, y).addScaledVector(f.along, fwd)
      const out = new THREE.Vector3().addScaledVector(f.side, Math.cos(th)).addScaledVector(f.up, Math.max(0, sn)).normalize()
      p.addScaledVector(out, rockDisp(p, 1))
      ring.push(p)
    }
    return ring
  }
  // Glyphs cut into the walls along the deeper passage (their own coordinates: metres along, height;
  // and where they are: rock shader below).
  const glyph: number[] = []
  let alongM = 0
  let last: THREE.Vector3 | null = null
  for (let k = 0; k <= steps; k++) {
    const i = MOUTH + ((LAST - MOUTH) * k) / steps
    const f = frameAt(i)
    tube.push(arch(f, 1, 1, 0))
    if (last) alongM += last.distanceTo(f.p)
    last = f.p
    const band = THREE.MathUtils.smoothstep(i, 2.5, 2.9) * (1 - THREE.MathUtils.smoothstep(i, 6.5, 6.9)) // (on down the passage to the hall)
    for (let j = 0; j <= SEG; j++) {
      const th = -0.28 + (j / SEG) * (Math.PI + 0.56)
      const y = f.q.h * Math.max(0, Math.sin(th)) ** 0.75
      const wall = Math.abs(Math.cos(th)) > 0.5 ? 1 : 0
      const inBand = THREE.MathUtils.smoothstep(y, 0.85, 1.0) * (1 - THREE.MathUtils.smoothstep(y, 2.5, 2.65))
      glyph.push(alongM * (Math.cos(th) > 0 ? 1 : -1), y, band * wall * inBand)
    }
  }
  // (the end: the arch drawn in and forward, a rounded wall)
  const fEnd = frameAt(LAST)
  for (let k = 1; k <= 8; k++) {
    const a = (k / 8) * (Math.PI / 2)
    tube.push(arch(fEnd, Math.cos(a) * 0.98 + 0.02, Math.cos(a) * 0.9 + 0.1, Math.sin(a) * fEnd.q.w * 0.75))
    for (let j = 0; j <= SEG; j++) glyph.push(0, 0, 0)
  }
  const tubeG = stripGeometry(tube)
  tubeG.setAttribute('aGlyph', new THREE.Float32BufferAttribute(glyph, 3))
  // The door: the end wall opened, 9 m wide and 6 m high, onto the Throat (inner/throat.ts) — the way down
  // into the hollow (docs/HOLLOW-MOON.md). (The drawn wall and its collider both: they're the same mesh.)
  {
    const pa = tubeG.getAttribute('position') as THREE.BufferAttribute
    const ix = tubeG.index!.array
    const keep: number[] = []
    const v = new THREE.Vector3()
    for (let t = 0; t < ix.length; t += 3) {
      v.set(0, 0, 0)
      for (let k = 0; k < 3; k++) v.add(new THREE.Vector3(pa.getX(ix[t + k]), pa.getY(ix[t + k]), pa.getZ(ix[t + k])).multiplyScalar(1 / 3))
      v.sub(fEnd.p)
      const fwd = v.dot(fEnd.along),
        x = v.dot(fEnd.side),
        y = v.dot(fEnd.up)
      if (fwd > -0.4 && Math.abs(x) < 5.3 && y < 6.3) continue
      keep.push(ix[t], ix[t + 1], ix[t + 2])
    }
    tubeG.setIndex(keep)
  }

  // ── The outcrop over the mouth: a thick lip of rock that the passage's arch runs back into the slope,
  // its face closing round the mouth, its back sinking under the ground where the cover is deep enough ──
  let shellEnd = MOUTH + 0.2
  for (let i = MOUTH; i < LAST; i += 0.05) {
    shellEnd = i
    const f = pathAt(i)
    if (naturalAt(f.e, f.s) > base + f.floor + f.h + 2.4) break
  }
  const shell: Ring[] = []
  const front: Ring[] = []
  const OUT_W = 2.2,
    OUT_H = 1.3
  const fM = frameAt(MOUTH)
  for (let k = 0; k <= 60; k++) {
    const i = MOUTH + ((shellEnd + 0.3 - MOUTH) * k) / 60
    const f = frameAt(i)
    const ring: Ring = []
    for (let j = 0; j <= SEG; j++) {
      const th = -0.45 + (j / SEG) * (Math.PI + 0.9)
      const sn = Math.sin(th)
      const x = (f.q.w + OUT_W) * Math.cos(th)
      const y = (f.q.h + OUT_H) * Math.sign(sn) * Math.pow(Math.abs(sn), 0.7)
      const p = f.p.clone().addScaledVector(f.side, x).addScaledVector(f.up, y)
      const out = new THREE.Vector3().addScaledVector(f.side, Math.cos(th)).addScaledVector(f.up, Math.max(0.2, sn)).normalize()
      p.addScaledVector(out, rockDisp(p, 1.6))
      ring.push(p)
    }
    shell.push(ring)
  }
  // The face: from the mouth's arch out to the outcrop's edge, bulging forward a little (a lip).
  const inner = tube[0]
  const outer = shell[0]
  for (let k = 0; k <= 6; k++) {
    const t = k / 6
    front.push(
      inner.map((p, j) => {
        const q = p.clone().lerp(outer[j], t)
        q.addScaledVector(fM.along, -Math.sin(t * Math.PI) * 0.8 - t * 0.2)
        q.addScaledVector(fM.up, Math.sin(t * Math.PI) * 0.15)
        const n = fbm(q.x * 0.8, q.y * 0.8, q.z * 0.8) - 0.5
        return q.addScaledVector(fM.along, n * 0.9)
      }),
    )
  }
  const sA = stripGeometry(shell),
    sB = stripGeometry(front)
  const shellG = mergeGeometries([sA.toNonIndexed(), sB.toNonIndexed()])!
  sA.dispose()
  sB.dispose()
  shellG.computeVertexNormals()

  // ── The lid: a collider only — the ground over the passage as it was, a regular 0.6 m grid in the
  // crater's frame, 5 cm under it, past where the outcrop sinks in. The physics cuts the passage's slot
  // all along near it, so this is what a rover driving over the hill stands on. (It isn't drawn: the drawn
  // terrain no longer cuts the slot beyond the mouth, so the hill is simply there.)
  const lid0 = Math.max(MOUTH, shellEnd - 0.35)
  const CELL = 0.6
  let e0 = Infinity,
    e1 = -Infinity,
    s0 = Infinity,
    s1 = -Infinity
  for (const t of TUBE) {
    e0 = Math.min(e0, t[0] - t[3] - 4.5)
    e1 = Math.max(e1, t[0] + t[3] + 4.5)
    s0 = Math.min(s0, t[1] - t[3] - 4.5)
    s1 = Math.max(s1, t[1] + t[3] + 4.5)
  }
  const nx = Math.ceil((e1 - e0) / CELL),
    ns = Math.ceil((s1 - s0) / CELL)
  const covered = (e: number, s: number) => {
    // (any segment: wide enough to cover the cut as the coarser chunks draw it, smeared past its steep walls)
    // (and only once the hill has closed over the passage: at the mouth it would stand across the way in, an
    // invisible wall that stopped the rover and pulled the camera in)
    // (gated on the nearest point of the path: a later segment's clamped start, wide plus the margin, reached
    // forward over the mouth)
    const from = Math.max(lid0, MOUTH + 0.3)
    if (nearestOnTube(e, s).i < from) return false
    for (const n of tubeSegments(e, s)) if (n.i >= from && n.d < n.w + 4) return true
    return false
  }
  const vIndex = new Map<number, number>()
  const lidPos: number[] = [],
    idx: number[] = []
  const vert = (ix: number, is: number) => {
    const key = ix * 100000 + is
    let k = vIndex.get(key)
    if (k !== undefined) return k
    const e = e0 + ix * CELL,
      s = s0 + is * CELL
    const [dx, dy, dz] = dirOfLocal(e, s)
    const hN = heightAtDir(dx, dy, dz, 0.25, false)
    const r = PLANET_R + hN - 0.05
    lidPos.push(dx * r + CENTRE.x, dy * r + CENTRE.y, dz * r + CENTRE.z)
    // (the Sun's baked visibility only every other vertex: it varies slowly; interpolated by the raster)
    k = lidPos.length / 3 - 1
    vIndex.set(key, k)
    return k
  }
  for (let ix = 0; ix < nx; ix++)
    for (let is = 0; is < ns; is++) {
      if (!covered(e0 + (ix + 0.5) * CELL, s0 + (is + 0.5) * CELL)) continue
      const a = vert(ix, is),
        b = vert(ix + 1, is),
        c = vert(ix, is + 1),
        d = vert(ix + 1, is + 1)
      idx.push(a, c, b, b, c, d)
    }
  let lidFlipped = false
  const lidG = new THREE.BufferGeometry()
  lidG.setAttribute('position', new THREE.Float32BufferAttribute(lidPos, 3))
  lidG.setIndex(idx)
  lidG.computeVertexNormals()
  {
    // (normals up: flip the winding if they came out down)
    const nrm = lidG.attributes.normal as THREE.BufferAttribute
    const pMid = new THREE.Vector3().fromBufferAttribute(lidG.attributes.position as THREE.BufferAttribute, 0).sub(CENTRE).normalize()
    if (new THREE.Vector3().fromBufferAttribute(nrm, 0).dot(pMid) < 0) {
      lidFlipped = true
      for (let k = 0; k < idx.length; k += 3) {
        const t = idx[k + 1]
        idx[k + 1] = idx[k + 2]
        idx[k + 2] = t
      }
      lidG.setIndex(idx)
      lidG.computeVertexNormals()
    }
  }

  // ── The passage's floor: the regolith it was cut down to, drawn here (the drawn terrain cuts the slot only
  // at the mouth: beyond it the floor would be missing). The same grid, at the cut floor's height, out to
  // under the walls; the terrain's own material, in the shadow it is always in, so it meets the mouth's
  // ground without a seam. ──
  const fIndex = new Map<number, number>()
  const floorPos: number[] = [],
    floorShade: number[] = [],
    fIdx: number[] = []
  const fVert = (ix: number, is: number) => {
    const key = ix * 100000 + is
    let k = fIndex.get(key)
    if (k !== undefined) return k
    const [dx, dy, dz] = dirOfLocal(e0 + ix * CELL, s0 + is * CELL)
    // (never up the slot's steep sides: at its edge and past the end wall the cut ground climbs to the surface,
    // and the floor followed it up in shards — along the hall, and across the door to the Throat)
    const top = caveBase() + insideOnTube(e0 + ix * CELL, s0 + is * CELL).floor + 0.35
    const r = PLANET_R + Math.min(heightAtDir(dx, dy, dz, 0.25, true), top) + 0.02
    floorPos.push(dx * r + CENTRE.x, dy * r + CENTRE.y, dz * r + CENTRE.z)
    floorShade.push(0, 0.25)
    k = floorPos.length / 3 - 1
    fIndex.set(key, k)
    return k
  }
  const onFloor = (e: number, s: number) => {
    for (const n of tubeSegments(e, s)) if (n.i >= MOUTH + 0.2 && n.d < n.w + 0.15) return true
    return false
  }
  for (let ix = 0; ix < nx; ix++)
    for (let is = 0; is < ns; is++) {
      if (!onFloor(e0 + (ix + 0.5) * CELL, s0 + (is + 0.5) * CELL)) continue
      const a = fVert(ix, is),
        b = fVert(ix + 1, is),
        c = fVert(ix, is + 1),
        d = fVert(ix + 1, is + 1)
      // (the same winding as the lid's, flipped the same way if that came out facing down)
      fIdx.push(...(lidFlipped ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
    }
  const floorG = new THREE.BufferGeometry()
  floorG.setAttribute('position', new THREE.Float32BufferAttribute(floorPos, 3))
  floorG.setAttribute('aShade', new THREE.Float32BufferAttribute(floorShade, 2))
  floorG.setIndex(fIdx)
  floorG.computeVertexNormals()

  // ── Boulders: fallen from the lip round the mouth and scattered down the approach ──
  const rocks: THREE.BufferGeometry[] = []
  let seed = 5
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const boulder = (p: THREE.Vector3, up: THREE.Vector3, size: number, k: number) => {
    const ico = new THREE.IcosahedronGeometry(size, 3)
    ico.deleteAttribute('normal')
    ico.deleteAttribute('uv')
    const g = mergeVertices(ico)
    ico.dispose()
    const pa = g.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < pa.count; v++) {
      const x = pa.getX(v),
        y = pa.getY(v),
        z = pa.getZ(v)
      const f = 0.72 + 0.55 * fbm(x * 1.2 + k * 3.1, y * 1.2, z * 1.2)
      pa.setXYZ(v, x * f * 1.15, y * f * 0.62, z * f)
    }
    g.computeVertexNormals()
    const q = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), up)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28))
    g.applyMatrix4(new THREE.Matrix4().compose(p.clone().addScaledVector(up, -size * 0.25), q, new THREE.Vector3(1, 1, 1)))
    rocks.push(g.toNonIndexed())
    g.dispose()
  }
  for (let k = 0; k < 64; k++) {
    // Round the mouth's feet, up the bank beside it, spilling onto the approach (off to the sides: not in the way).
    const side = rnd() < 0.5 ? -1 : 1
    const p = fM.p
      .clone()
      .addScaledVector(fM.side, side * (fM.q.w + 0.6 + rnd() * 9))
      .addScaledVector(fM.along, -rnd() * 6 + 2.5 * rnd())
    const d = p.clone().sub(CENTRE).normalize()
    boulder(
      d
        .clone()
        .multiplyScalar(PLANET_R + heightAtDir(d.x, d.y, d.z, 0.25))
        .add(CENTRE),
      d,
      0.3 + rnd() * rnd() * 1.9,
      k,
    )
  }
  for (let k = 0; k < 6; k++) {
    // A few heavy blocks on top of the lip.
    const f = frameAt(MOUTH + rnd() * (shellEnd - MOUTH))
    const p = f.p
      .clone()
      .addScaledVector(f.side, (rnd() - 0.5) * 2 * (f.q.w + 1.5))
      .addScaledVector(f.up, f.q.h + OUT_H * 0.9)
    boulder(p, f.up, 0.6 + rnd() * 1.1, 40 + k)
  }
  // (each boulder solid: its own hull — they were driven through)
  const hulls = rocks.map((g) => new Float32Array(g.attributes.position.array))
  const rubble = mergeGeometries(rocks)!
  for (const r of rocks) r.dispose()
  // Where the evidence stands: the chamber's middle, its end wall, a spot on its floor for the probe.
  const place = (i: number, across: number) => {
    const f = frameAt(i)
    const d = f.p.clone().addScaledVector(f.side, across).sub(CENTRE).normalize()
    const p = d
      .clone()
      .multiplyScalar(PLANET_R + heightAtDir(d.x, d.y, d.z, 0.25))
      .add(CENTRE)
    return { p, up: d, along: f.along, side: f.side }
  }
  // (the hologram to one side of the chamber: in its middle it stood between the passage and what waits at
  // the end, and its glow hid it)
  // The research hall's fittings (world/caveFacility.ts), along the hall's own frame; the dais at its left
  // side, off the line from the hall's entrance to what waits at its end.
  const hallFrame = (i: number) => {
    const f = frameAt(i)
    return { p: f.p, up: f.up, along: f.along, side: f.side, w: f.q.w, h: f.q.h }
  }
  const facility = buildFacility(hallFrame, place, HALL.i0, HALL.i1, { i: 8.15, across: -7.5 })
  // The hologram on the dais (great now: 2.4×); the mural across the end wall; the probe on the deck.
  // (the mural on the end wall's face, over the door to the Throat: a lintel)
  const evidence = { chamber: facility.dais, end: place(LAST, 0), endDepth: 0.35, probe: place(8.55, 9.5) }
  return { tubeG, shellG, lidG, floorG, rubble, hulls, mouth: fM, evidence, facility }
}

/** Dust motes hanging in the passage's air, seen only where the headlamp falls. */
function makeMotes() {
  const N = 600
  const pos = new Float32Array(N * 3)
  let seed = 9
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  for (let i = 0; i < N; i++) {
    const f = frameAt(MOUTH + rnd() * (LAST - MOUTH))
    const p = f.p
      .clone()
      .addScaledVector(f.side, (rnd() - 0.5) * 1.7 * f.q.w)
      .addScaledVector(f.up, 0.3 + rnd() * f.q.h * 0.8)
    pos.set([p.x, p.y, p.z], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const m = new THREE.ShaderMaterial({
    uniforms: { uLamp: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: /* glsl */ `uniform vec3 uLamp; uniform vec3 uDir; uniform float uK; uniform float uT; varying float vB;
void main() {
  vec3 p = position + vec3(sin(uT * 0.21 + position.y * 3.0), cos(uT * 0.17 + position.x * 2.0), sin(uT * 0.13 + position.z * 2.5)) * 0.12;
  vec3 d = p - uLamp; float l = length(d);
  vB = smoothstep(0.82, 0.95, dot(d / max(l, 1e-3), uDir)) * smoothstep(16.0, 2.0, l) * uK;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = vB < 0.01 ? 0.0 : 1.2 + 14.0 / -mv.z;
}`,
    fragmentShader: /* glsl */ `varying float vB; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vec3(1.0, 0.85, 0.65) * exp(-r * 3.0) * vB * 0.16, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const p = new THREE.Points(g, m)
  p.frustumCulled = false
  return p
}

const caveT = { value: 0 }
/** Glyphs in rows of cells along the walls: strokes (bars, crossbars, rings, slashes) chosen per cell, with gaps between words. */
const GLYPH_GLSL = /* glsl */ `
float glyphAt(vec3 g) {
  if (g.z < 0.01) return 0.0;
  // Small, as cut by a hand: 11 cm cells, two rows to a line, lines 0.3 m apart.
  vec2 q = vec2(g.x / 0.11, (g.y - 1.2) / 0.15);
  vec2 c = floor(q), f = fract(q);
  if (mod(c.y, 3.0) > 1.5 || g.y < 1.2 || g.y > 2.1) return 0.0;
  float w = 0.09;
  float st = step(abs(f.x - 0.5), w) * step(0.12, f.y) * step(f.y, 0.88) * step(0.45, hash12(c + 1.3));
  st = max(st, step(abs(f.y - (0.25 + 0.5 * hash12(c + 2.1))), w) * step(0.18, f.x) * step(f.x, 0.82) * step(0.35, hash12(c + 3.7)));
  st = max(st, step(abs(length(f - 0.5) - 0.26), w * 0.8) * step(0.72, hash12(c + 5.9)));
  st = max(st, step(abs(f.x - f.y), w * 1.3) * step(0.18, f.x) * step(f.x, 0.82) * step(0.8, hash12(c + 7.1)));
  st = max(st, step(length(f - vec2(0.5, 0.8)), 0.09) * step(0.85, hash12(c + 8.3)));
  st *= step(0.22, hash12(vec2(floor(q.x / 6.0), c.y) + 9.0));
  return st * g.z;
}`

export function Cave({ pose }: { pose: React.RefObject<RoverPose> }) {
  const built = useMemo(buildCave, [])
  const watcher = useMemo(createWatcher, [])
  // The hall's crew: eight of them at work (caveFacility.ts workstations) — at the consoles round the
  // hologram, at the specimen tubes, at the telescope. Drawn only when you're near the hall.
  const crew = useMemo(
    () =>
      built.facility.workstations.map((ws, j) => {
        const w = createWatcher()
        w.root.traverse((o) => void (o.castShadow = false)) // (the Sun is out down here)
        w.root.position.copy(ws.p)
        w.root.quaternion.copy(ws.q)
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(ws.q)
        // What they look at while working: the console's screen, the tube's specimen, the scope's eyepiece.
        const at = ws.p
          .clone()
          .addScaledVector(fwd, ws.task === 'console' ? 1.0 : 1.9)
          .addScaledVector(ws.up, ws.task === 'console' ? 1.1 : ws.task === 'inspect' ? 2.1 : 2.4)
        return { w, ws, at, ph: j * 7.3 }
      }),
    [built],
  )
  useEffect(() => () => crew.forEach((c) => c.w.dispose()), [crew])
  const earthMap = useLoader(THREE.TextureLoader, '/textures/sky/earth-day-2k.jpg')
  const evidence = useMemo(() => {
    const e = built.evidence
    return buildEvidence(e.chamber, e.end, e.endDepth, e.probe, earthMap, 2.4, 0, 1.9, 2.2)
  }, [built, earthMap])
  useEffect(() => () => evidence.dispose(), [evidence])
  const creatureBody = useRef<RapierRigidBody>(null)
  const evidenceRoot = useMemo(() => ({ current: evidence.root as THREE.Object3D | null }), [evidence])
  const facilityRoot = useMemo(() => ({ current: built.facility.root as THREE.Object3D | null }), [built])
  // (the hall's fittings likewise: under the ground, their sunlight shadows fell on the hill outside)
  useEffect(() => {
    for (const r of [evidence.root, built.facility.root]) r.traverse((o) => void (o.castShadow = false))
  }, [evidence, built])
  useEffect(() => () => built.facility.dispose(), [built])
  const rock = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: 0x5a5852, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aGlyph; varying vec3 vRockP; varying vec3 vGlyph;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockP = (modelMatrix * vec4(position, 1.0)).xyz; vGlyph = aGlyph;')
      sh.uniforms.uCaveT = caveT
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vRockP; varying vec3 vGlyph; uniform float uCaveT;\n' + NOISE_GLSL + PERTURB_GLSL + GLYPH_GLSL,
        )
        // Rock: knobbly at a hand's breadth, gritty finer, as a bump; banded faintly (old flows); the dents dark.
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
float rh = vnoise3(vRockP * 2.3) * 0.07 + vnoise3(vRockP * 7.0) * 0.02 + vnoise3(vRockP * 21.0) * 0.006;
normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(rh), dFdy(rh)), faceDirection);`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float band = 0.5 + 0.5 * sin(dot(vRockP, vec3(0.31, 2.1, 0.27)) + vnoise3(vRockP * 0.7) * 4.0);
diffuseColor.rgb *= (0.55 + 0.6 * vnoise3(vRockP * 2.3)) * (0.85 + 0.2 * band);
float gl = glyphAt(vGlyph);
diffuseColor.rgb *= 1.0 - 0.7 * gl; // (cut into the rock: dark)`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
// The glyphs glow faintly, a slow pulse running along the lines as if something were read out.
totalEmissiveRadiance += vec3(${ALIEN_GLOW.r.toFixed(2)}, ${ALIEN_GLOW.g.toFixed(2)}, ${ALIEN_GLOW.b.toFixed(2)}) * gl * (0.035 + 0.16 * pow(0.5 + 0.5 * sin(vGlyph.x * 0.5 - uCaveT * 1.1), 8.0));`,
        )
    }
    m.customProgramCacheKey = () => 'cave-rock-3'
    return m
  }, [])
  const floorMat = useMemo(createTerrainMaterial, [])
  const motes = useMemo(makeMotes, [])
  const colliders = useMemo(() => {
    const tri = (g: THREE.BufferGeometry) => {
      const ni = g.index ? g.toNonIndexed() : g
      const v = new Float32Array(ni.attributes.position.array)
      const i = new Uint32Array(v.length / 3).map((_, k) => k)
      if (ni !== g) ni.dispose()
      return [v, i] as [Float32Array, Uint32Array]
    }
    return { lid: tri(built.lidG), shell: tri(built.shellG), tube: tri(built.tubeG) }
  }, [built])
  useEffect(
    () => () => {
      for (const g of [built.tubeG, built.shellG, built.lidG, built.floorG, built.rubble, motes.geometry]) g.dispose()
      for (const m of [rock, floorMat, motes.material as THREE.Material]) m.dispose()
      watcher.dispose()
    },
    [built, watcher, rock, floorMat, motes],
  )

  // Where the creature stands (on the chamber floor, facing back down the passage), and where you wake.
  const spot = useMemo(() => {
    const base = caveBase()
    const n = nearestOnTube(CREATURE_AT[0], CREATURE_AT[1])
    const at = worldAt(CREATURE_AT[0], CREATURE_AT[1], base + n.floor)
    const back = frameAt(LAST - 1.6)
      .p.clone()
      .sub(at.p)
    back.addScaledVector(at.up, -back.dot(at.up)).normalize()
    const right = new THREE.Vector3().crossVectors(at.up, back)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, at.up, back))
    // Out on the approach, facing into the crater (away from the mouth).
    const m = frameAt(0)
    // (on the open floor near the crater's middle, on the ground itself: the path's frame stands at the
    // passage's floor ~7 m under the plain — the rover woke inside the hill — and just in front of the
    // mouth the graded approach's edge left it high-centred on a ridge)
    const wd = new THREE.Vector3(...dirOfLocal(0, -3))
    const wakeAt = groundPoint(wd.clone().multiplyScalar(PLANET_R).add(CENTRE)).addScaledVector(wd, 0.9)
    const wf = m.along.clone().negate()
    const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wf, m.up, new THREE.Vector3().crossVectors(wf, m.up)))
    return { p: at.p, up: at.up, q, wakeAt, wq }
  }, [])

  const lamp = useRef<THREE.SpotLight>(null)
  const lampTarget = useMemo(() => new THREE.Object3D(), [])
  const beam = useRef<THREE.Mesh>(null)
  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 } },
        vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = position.z / 16.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); gl_FragColor = vec4(vec3(1.0, 0.82, 0.58) * c * (1.0 - vL) * smoothstep(0.0, 0.06, vL) * 0.06 * uK, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  )
  // (apex at the lamp, opening along +z: Object3D.lookAt points +z at the target)
  const beamGeo = useMemo(() => new THREE.ConeGeometry(3.6, 16, 32, 1, true).translate(0, -8, 0).rotateX(-Math.PI / 2), [])
  useEffect(() => () => (beamMat.dispose(), beamGeo.dispose()), [beamMat, beamGeo])
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion() }), [])
  const enc = useRef({ blink: 2, woke: false })
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __cave?: unknown }
    w.__cave = { spot, built }
  }, [spot, built])

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    caveT.value = t
    evidence.update(t)
    built.facility.update(t)
    const P = pose.current
    // How deep in the cave the rover is: on the passage, past the mouth, faded in over the first metres.
    let inside = 0,
      along = -1
    if (P.ready) {
      const d = tmp.v.copy(P.position).sub(CENTRE).normalize()
      const l = localOf(d.x, d.y, d.z)
      if (l) {
        const n = insideOnTube(l[0], l[1])
        along = n.i
        // In it only when under its roof: on the passage's footprint AND down at its floor. (Without the
        // height check the hill over the hall — 32 m wide — counted as inside: the world went dark, the
        // headlamp came on and the bars came in, out in the open.)
        const above = P.position.distanceTo(CENTRE) - PLANET_R - (caveBase() + n.floor)
        if (n.d < n.w + 0.6 && above < n.h + 0.5) inside = THREE.MathUtils.clamp((n.i - MOUTH + 0.1) / 0.7, 0, 1) * (1 - THREE.MathUtils.smoothstep(above, n.h - 0.5, n.h + 0.5))
      }
    }
    // (and on past the hall's door: the Throat and the hollow inside — inner/zone.ts)
    inside = Math.max(inside, cinema.inner)
    cinema.cave += (inside - cinema.cave) * (1 - Math.exp(-dt * 1.2))
    // In the research hall: its lab lighting comes up (Lighting.tsx, the grade in RenderPipeline.tsx).
    const lab = inside * THREE.MathUtils.smoothstep(along, HALL.i0 - 0.45, HALL.i0 + 0.15)
    cinema.lab += (lab - cinema.lab) * (1 - Math.exp(-dt * 1.5))
    // The crew at work.
    const crewOn = inside > 0.2 && along > HALL.i0 - 1.6 && cinema.innerOpen < 0.5
    for (const c of crew) {
      c.w.root.visible = crewOn
      if (!crewOn) continue
      const tt = t + c.ph
      // Glancing at you when you come close; otherwise at the work.
      const near = P.ready && P.position.distanceTo(c.ws.p) < 6
      c.w.update(tt, dt, near ? camera.position : c.at, near ? 0.7 : 0.55)
      c.w.u.uEye.value = 0.7
      const [a0, a1] = c.w.arms
      if (c.ws.task === 'console') {
        // Both hands out over the console, tapping in turn; the fingers quick.
        a0.rotation.x = -0.78 + 0.05 * Math.sin(tt * 1.7) - 0.1 * Math.max(0, Math.sin(tt * 6.3))
        a1.rotation.x = -0.74 + 0.05 * Math.sin(tt * 1.9 + 1) - 0.1 * Math.max(0, Math.sin(tt * 6.3 + 2.4))
        c.w.fingers.forEach((f, i) => (f.rotation.x = -0.2 - 0.55 * (0.5 + 0.5 * Math.sin(tt * (7 + (i % 4)) + i * 1.9))))
      } else if (c.ws.task === 'inspect') {
        // One hand raised to the glass, the other at its side, slowly tracing.
        a0.rotation.x = -1.25 + 0.12 * Math.sin(tt * 0.6)
        a0.rotation.z = 0.18 + 0.1 * Math.sin(tt * 0.45)
        a1.rotation.x = -0.15
      } else {
        // At the scope's controls: both hands at its pier, adjusting.
        a0.rotation.x = -0.55 + 0.08 * Math.sin(tt * 1.1)
        a1.rotation.x = -0.6 + 0.08 * Math.sin(tt * 0.9 + 2)
      }
    }
    cinema.wants.cave = cinema.cave > 0.3 && cinema.inner < 0.5 ? 0.6 : 0

    // The headlamp.
    const L = lamp.current
    const lampK = THREE.MathUtils.clamp((cinema.cave - 0.05) / 0.4, 0, 1)
    if (L && P.ready) {
      L.intensity = 170 * lampK * (1 - 0.75 * hunt.fail) * (1 + 0.03 * Math.sin(t * 37) * lampK)
      L.position.copy(P.position).addScaledVector(P.frame.up, 1.35).addScaledVector(P.forward, 1.6)
      lampTarget.position.copy(L.position).addScaledVector(P.forward, 10).addScaledVector(P.frame.up, -1.4)
      // (a directed shot is lit by the same lamp, put where the shot wants it: no new light)
      const cl = cinema.cut?.light ?? cinema.spot
      if (cl) {
        L.position.copy(cl.pos)
        lampTarget.position.copy(cl.at)
        L.intensity = cl.k
      }
      lampTarget.updateMatrixWorld()
      const bm = beam.current
      if (bm) {
        bm.position.copy(L.position)
        bm.lookAt(lampTarget.position)
        bm.scale.setScalar(lampK > 0.01 && !cinema.cut && !cinema.spot ? 1 : 1e-6)
        beamMat.uniforms.uK.value = lampK
      }
      const mu = (motes.material as THREE.ShaderMaterial).uniforms
      mu.uLamp.value.copy(L.position)
      mu.uDir.value.copy(lampTarget.position).sub(L.position).normalize()
      mu.uK.value = lampK
      mu.uT.value = t
    }

    // ── The encounter ──
    const g = watcher.root
    const s = story
    const dist = P.ready ? P.position.distanceTo(spot.p) : 99
    tmp.w
      .copy(spot.p)
      .addScaledVector(spot.up, 1.6)
      .sub(L ? L.position : spot.p)
      .normalize()
    const lit = lampK * THREE.MathUtils.smoothstep(tmp.w.dot(P.forward), 0.75, 0.95) * (1 - THREE.MathUtils.smoothstep(dist, 7, 18))
    s.creature.dist = dist
    s.creature.lit = lit
    // It is only here once the ship has come (before, the chamber is empty: only what they left).
    const present = s.phase === 'landed' || s.phase === 'encounter'
    // Its eyes show from the dark first, far down the passage; when the light finds it, it is there.
    if (present && s.phase !== 'encounter' && along > MOUTH + 2.4 && dist < 11 && lit > 0.35) setPhase('encounter')
    if (s.phase === 'encounter' && s.t > 2.6) setPhase('trip')
    if (s.phase === 'trip' && s.t > 8.6 && !enc.current.woke) {
      // Come to outside the mouth.
      enc.current.woke = true
      roverControl.teleport?.(spot.wakeAt, spot.wq)
      setPhase('wake')
    }
    // The hallucination: the world bends from the moment it looks at you, peaks, goes white; you come to
    // outside, the white thinning, the bending ebbing away.
    if (s.phase === 'encounter') s.trip += (0.25 - s.trip) * (1 - Math.exp(-dt * 0.8))
    else if (s.phase === 'trip') {
      s.trip = Math.min(1, 0.25 + s.t / 4)
      s.flash = THREE.MathUtils.smoothstep(s.t, 7, 8.4)
    } else if (s.phase === 'wake') {
      s.flash = Math.max(0, 1 - s.t / 3.5)
      s.trip = Math.max(0, 1 - s.t / 9)
    } else {
      s.trip = Math.max(0, s.trip - dt * 0.2)
      s.flash = Math.max(0, s.flash - dt * 0.5)
    }
    // The figure: breathing, its head turning to the light, then (in the trip) dissolving.
    const fade = s.phase === 'trip' ? Math.max(0, 1 - Math.max(0, s.t - 2.5) / 2.2) : present ? 1 : 0
    watcher.u.uFade.value = fade
    g.visible = fade > 0.001
    creatureBody.current?.setEnabled(fade > 0.5)
    g.position.copy(spot.p)
    g.quaternion.copy(spot.q)
    // Its motion (world/creature.ts): the slow breath, the head's sudden turns toward the light, the fingers.
    if (g.visible) watcher.update(t, dt, camera.position, s.phase === 'encounter' || s.phase === 'trip' ? 1 : lit)
    // Eyes: seen in the dark from far down the passage (dim), flaring in the encounter; blinking.
    enc.current.blink -= dt
    if (enc.current.blink < -0.15) enc.current.blink = 2.5 + Math.random() * 3
    const open = enc.current.blink < 0 ? Math.abs(Math.cos((enc.current.blink / 0.15) * Math.PI)) : 1
    const eyeK = (along > MOUTH + 1.2 && present ? 1.2 : 0) * (s.phase === 'encounter' ? 2.2 : 1) * fade
    watcher.u.uEye.value = eyeK * open
    // The eye is drawn to it while it is there.
    if (s.phase === 'encounter') {
      s.look.at.copy(spot.p).addScaledVector(spot.up, 2.2)
      s.look.w = Math.min(0.75, s.t / 1.2)
      s.look.fov = 44
    } else if (s.phase === 'trip') s.look.w = Math.max(0, 0.75 - s.t / 3)
  })

  return (
    <>
      {/* (the passage casts no sunlight shadow: it lies under the ground, which isn't in the Sun's shadow
          map, so its roof threw a dark strip on the open hill ~10 m beside the hall. Inside, the Sun is out.) */}
      <SurfaceOnly>
      <mesh geometry={built.tubeG} material={rock} receiveShadow />
      <mesh geometry={built.shellG} material={rock} castShadow receiveShadow />
      <mesh geometry={built.floorG} material={floorMat} receiveShadow />
      <mesh geometry={built.rubble} material={rock} castShadow receiveShadow />
      </SurfaceOnly>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={colliders.lid} />
        <TrimeshCollider args={colliders.shell} />
        {/* The passage's own rock: its walls exact (the ground's slot was only roughly the passage's width),
            and the camera kept inside them. */}
        <TrimeshCollider args={colliders.tube} />
        {built.hulls.map((h, i) => (
          <ConvexHullCollider key={i} args={[h]} />
        ))}
      </RigidBody>
      <SurfaceOnly>
        <primitive object={motes} />
      </SurfaceOnly>
      <primitive object={watcher.root} />
      {crew.map((c, i) => (
        <primitive key={i} object={c.w.root} />
      ))}
      {/* Its body: you can't drive through it while it's there. */}
      <RigidBody ref={creatureBody} type="fixed" colliders={false} position={spot.p.toArray()}>
        <BallCollider args={[0.5]} position={spot.up.clone().multiplyScalar(0.6).toArray()} />
        <BallCollider args={[0.45]} position={spot.up.clone().multiplyScalar(1.6).toArray()} />
        <BallCollider args={[0.35]} position={spot.up.clone().multiplyScalar(2.4).toArray()} />
      </RigidBody>
      <SurfaceOnly>
        <primitive object={evidence.root} />
      </SurfaceOnly>
      {/* The research furniture solid where it's drawn (physics/AutoColliders.tsx). */}
      <AutoColliders root={evidenceRoot} delay={800} />
      <SurfaceOnly>
        <primitive object={built.facility.root} />
      </SurfaceOnly>
      <AutoColliders root={facilityRoot} delay={900} />
      {/* The specimen tubes' glass (see-through, so not fitted automatically). */}
      <RigidBody type="fixed" colliders={false}>
        {built.facility.solids.map((s, i) => (
          <CylinderCollider
            key={i}
            args={[s.h / 2, s.r]}
            position={s.p
              .clone()
              .addScaledVector(s.up, s.h / 2)
              .toArray()}
            quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.up).toArray() as [number, number, number, number]}
          />
        ))}
      </RigidBody>
      <mesh ref={beam} geometry={beamGeo} material={beamMat} renderOrder={21} frustumCulled={false} scale={1e-6} />
      <primitive object={lampTarget} />
      <spotLight ref={lamp} target={lampTarget} color="#ffd39a" intensity={0} distance={42} angle={0.5} penumbra={0.55} decay={1.6} />
    </>
  )
}
