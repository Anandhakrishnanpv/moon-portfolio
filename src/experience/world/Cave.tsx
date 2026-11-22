import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, PLANET_R } from './planet'
import { caveBase, heightAtDir, surfaceAtDir } from '../terrain/heightfield'
import { createTerrainMaterial } from '../terrain/terrainMaterial'
import { SUN_DIR } from './constants'
import { CREATURE_AT, dirOfLocal, localOf, MOUTH, nearestOnTube, TUBE } from './cavePlace'
import { ALIEN_GLOW, cinema } from './cinema'
import { setPhase, story } from './story'
import { roverControl } from '../rover/roverControl'
import type { RoverPose } from '../rover/pose'
import { NOISE_GLSL, PERTURB_GLSL } from '../../shaders/common'

/**
 * The cave (world/cavePlace.ts lays it out). From outside: a dark mouth low in the crater's north wall
 * under a lip of rock, boulders fallen round it — nothing else; the passage runs under the ground, whose
 * surface over it is a lid shaped as the ground was (drawn with the terrain's own material). Inside: a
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
/**
 * Sun visibility at a ground point, baked as the terrain bakes it (terrain/chunk.ts): march toward the
 * Sun over the ground; the horizon rising over its disc puts the point in shadow. The lid must match the
 * ground round it (in the crater's shadow, or not).
 */
function sunVisibility(dx: number, dy: number, dz: number, h: number) {
  const [sx, sy, sz] = [SUN_DIR.x, SUN_DIR.y, SUN_DIR.z]
  const sh = Math.hypot(sx, sz) || 1
  const tanEl = sy / sh
  const disc = 0.0093
  let ex = -dy,
    ey = dx
  const ez = 0
  const el = Math.hypot(ex, ey) || 1
  ex /= el
  ey /= el
  const tx = ey * dz - ez * dy,
    ty = ez * dx - ex * dz,
    tz = ex * dy - ey * dx
  const ax = (ex * sx + tx * sz) / sh,
    ay = (ey * sx + ty * sz) / sh,
    az = (ez * sx + tz * sz) / sh
  const R = PLANET_R
  let vis = 1
  for (let t = 0.4; t < 260; t *= 1.3) {
    const ang = t / R,
      c = Math.cos(ang),
      s = Math.sin(ang)
    const hs = heightAtDir(dx * c + ax * s, dy * c + ay * s, dz * c + az * s, Math.max(0.45, t * 0.08), false)
    const margin = ((R + hs) * c - (R + h) - 0.05) / ((R + hs) * s) - tanEl
    vis = Math.min(vis, 1 - Math.min(1, Math.max(0, (margin + disc) / (2 * disc))))
    if (vis <= 0) break
  }
  return vis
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
  for (let k = 0; k <= steps; k++) tube.push(arch(frameAt(MOUTH + ((LAST - MOUTH) * k) / steps), 1, 1, 0))
  // (the end: the arch drawn in and forward, a rounded wall)
  const fEnd = frameAt(LAST)
  for (let k = 1; k <= 8; k++) {
    const a = (k / 8) * (Math.PI / 2)
    tube.push(arch(fEnd, Math.cos(a) * 0.98 + 0.02, Math.cos(a) * 0.9 + 0.1, Math.sin(a) * fEnd.q.w * 0.75))
  }
  const tubeG = stripGeometry(tube)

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

  // ── The lid: the ground over the passage as it was (terrain material), from where the outcrop sinks
  // in to past the end wall ──
  const lidRings: Ring[] = []
  const shade: number[] = []
  const ACROSS = 22
  const lid0 = Math.max(MOUTH, shellEnd - 0.35)
  const main = Math.ceil((LAST - lid0) * 30)
  for (let k = 0; k <= main + 12; k++) {
    const i = Math.min(LAST, lid0 + (Math.min(k, main) / main) * (LAST - lid0))
    const extra = k > main ? ((k - main) / 12) * (fEnd.q.w + 2.5) : 0
    const f = frameAt(i)
    const W = f.q.w + 2.2
    const ring: Ring = []
    for (let j = 0; j <= ACROSS; j++) {
      const x = -W + (2 * W * j) / ACROSS
      const pp = f.p.clone().addScaledVector(f.side, x).addScaledVector(f.along, extra)
      const d = pp.clone().sub(CENTRE).normalize()
      const l = localOf(d.x, d.y, d.z)!
      const edge = Math.abs(x) > f.q.w + 1.4 ? -0.12 : 0.02
      const hN = naturalAt(l[0], l[1])
      ring.push(
        d
          .clone()
          .multiplyScalar(PLANET_R + hN + edge)
          .add(CENTRE),
      )
      shade.push(sunVisibility(d.x, d.y, d.z, hN), surfaceAtDir(d.x, d.y, d.z, 1, true).fresh)
    }
    lidRings.push(ring)
  }
  const lidG = stripGeometry(lidRings)
  lidG.setAttribute('aShade', new THREE.Float32BufferAttribute(shade, 2))
  // (its normals must face up: the strip's winding is the arch's; flip it if it came out down)
  {
    const nrm = lidG.attributes.normal as THREE.BufferAttribute
    const mid = Math.floor(nrm.count / 2)
    const pMid = new THREE.Vector3()
      .fromBufferAttribute(lidG.attributes.position as THREE.BufferAttribute, mid)
      .sub(CENTRE)
      .normalize()
    if (new THREE.Vector3().fromBufferAttribute(nrm, mid).dot(pMid) < 0) {
      const ix = lidG.index!.array as Uint32Array | Uint16Array
      for (let k = 0; k < ix.length; k += 3) {
        const tq = ix[k + 1]
        ix[k + 1] = ix[k + 2]
        ix[k + 2] = tq
      }
      lidG.computeVertexNormals()
    }
  }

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
  const rubble = mergeGeometries(rocks)!
  for (const r of rocks) r.dispose()
  return { tubeG, shellG, lidG, rubble, mouth: fM }
}

/** The creature: tall, thin, long-skulled; built about its feet (y up, facing +z). */
function buildCreature() {
  const parts: THREE.BufferGeometry[] = []
  const head: THREE.BufferGeometry[] = []
  const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry, m: THREE.Matrix4) => {
    g.deleteAttribute('uv')
    g.applyMatrix4(m)
    list.push(g.index ? g.toNonIndexed() : g)
  }
  const add = (
    list: THREE.BufferGeometry[],
    g: THREE.BufferGeometry,
    p: [number, number, number],
    r: [number, number, number] = [0, 0, 0],
    s: [number, number, number] = [1, 1, 1],
  ) => put(list, g, new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)))
  const limb = (list: THREE.BufferGeometry[], a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    put(list, new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 12, 4), new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, new THREE.Vector3(1, 1, 1)))
    put(list, new THREE.SphereGeometry(r0 * 1.15, 12, 8), new THREE.Matrix4().makeTranslation(a.x, a.y, a.z))
  }
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  // Legs: long, the knees a little back (it stands like a heron).
  for (const s of [-1, 1]) {
    limb(parts, V(s * 0.12, 1.32, 0), V(s * 0.14, 0.72, -0.08), 0.075, 0.06)
    limb(parts, V(s * 0.14, 0.72, -0.08), V(s * 0.13, 0.08, 0.02), 0.06, 0.04)
    add(parts, new THREE.CapsuleGeometry(0.04, 0.22, 4, 8), [s * 0.13, 0.04, 0.12], [Math.PI / 2, 0, 0])
  }
  // Body: a narrow lathe from the hips to the shoulders, the ribcage a little proud.
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    prof.push(new THREE.Vector2(0.11 + 0.07 * Math.sin(Math.PI * Math.pow(t, 0.8)) + (t > 0.55 ? 0.02 * Math.sin(t * 40) : 0), 1.3 + t * 0.78))
  }
  add(parts, new THREE.LatheGeometry(prof, 24), [0, 0, 0], [0, 0, 0], [1, 1, 0.72])
  limb(parts, V(0, 2.06, 0), V(0, 2.3, 0.04), 0.05, 0.045) // (the neck)
  // Arms: down to the knees, three long fingers.
  for (const s of [-1, 1]) {
    limb(parts, V(s * 0.2, 2.02, 0), V(s * 0.27, 1.5, 0.02), 0.045, 0.035)
    limb(parts, V(s * 0.27, 1.5, 0.02), V(s * 0.3, 0.98, 0.1), 0.035, 0.028)
    for (let f = -1; f <= 1; f++) limb(parts, V(s * 0.3, 0.98, 0.1), V(s * (0.31 + f * 0.02), 0.7, 0.13 + f * 0.035), 0.012, 0.006)
  }
  // Head (its own group, it turns): a long skull swept back, a narrow face.
  add(head, new THREE.SphereGeometry(0.2, 32, 24), [0, 0.12, -0.12], [-0.5, 0, 0], [0.85, 1.0, 1.7])
  add(head, new THREE.SphereGeometry(0.12, 24, 16), [0, 0.0, 0.1], [0.2, 0, 0], [0.9, 1.2, 1.0])
  const body = mergeGeometries(parts)!
  const skull = mergeGeometries(head)!
  for (const g of [...parts, ...head]) g.dispose()
  return { body, skull }
}

const creatureU = { uFade: { value: 1 }, uT: { value: 0 } }
function makeSkin() {
  const m = new THREE.MeshStandardMaterial({ color: 0x141a17, roughness: 0.32, metalness: 0.08 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFade = creatureU.uFade
    sh.uniforms.uT = creatureU.uT
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCP = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCP; uniform float uFade; uniform float uT;\n' + NOISE_GLSL)
      // Dissolving: gone in a drift of noise, its edges burning in the alien light.
      .replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nfloat dn = vnoise3(vCP * 9.0 + vec3(0.0, uT * 0.4, 0.0));\nif (dn > uFade) discard;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// A wet rim of light where the skin turns away, faintly the alien colour; the dissolving edge burning.
float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.0);
totalEmissiveRadiance += vec3(${ALIEN_GLOW.r.toFixed(2)}, ${ALIEN_GLOW.g.toFixed(2)}, ${ALIEN_GLOW.b.toFixed(2)}) * (rim * 0.08 + smoothstep(uFade - 0.06, uFade, dn) * step(uFade, 0.99) * 1.4);`,
      )
  }
  m.customProgramCacheKey = () => 'creature-skin'
  return m
}

/** An eye: an almond of light with a slit pupil; `uOpen` lids it, `uK` its brightness. */
function makeEyeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uOpen: { value: 1 }, uK: { value: 0 }, uCol: { value: ALIEN_GLOW.clone() }, uT: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uOpen; uniform float uK; uniform vec3 uCol; uniform float uT; varying vec2 vUv;
void main() {
  vec2 p = vUv;
  float lid = max(uOpen, 0.02) * 0.42;
  float inside = smoothstep(0.03, -0.03, abs(p.y) - lid * (1.0 - p.x * p.x));
  float iris = inside * (0.55 + 0.45 * (1.0 - length(p * vec2(1.0, 2.2))));
  float slit = smoothstep(0.08 + 0.03 * sin(uT * 1.7), 0.03, abs(p.x)) * inside;
  float halo = exp(-dot(p * vec2(0.8, 2.0), p * vec2(0.8, 2.0)) * 2.5) * 0.3 * max(uOpen, 0.15);
  gl_FragColor = vec4(uCol * (iris * (1.0 - slit * 0.95) + halo) * uK, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  })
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

export function Cave({ pose }: { pose: React.RefObject<RoverPose> }) {
  const built = useMemo(buildCave, [])
  const creature = useMemo(buildCreature, [])
  const rock = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: 0x5a5852, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockP = (modelMatrix * vec4(position, 1.0)).xyz;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRockP;\n' + NOISE_GLSL + PERTURB_GLSL)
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
diffuseColor.rgb *= (0.55 + 0.6 * vnoise3(vRockP * 2.3)) * (0.85 + 0.2 * band);`,
        )
    }
    m.customProgramCacheKey = () => 'cave-rock-2'
    return m
  }, [])
  const lidMat = useMemo(() => {
    const m = createTerrainMaterial()
    // (behind the terrain where both are drawn — far off, where the slot isn't cut — so the terrain wins)
    m.polygonOffset = true
    m.polygonOffsetFactor = 2
    m.polygonOffsetUnits = 4
    return m
  }, [])
  const skin = useMemo(makeSkin, [])
  const eyeMats = useMemo(() => [makeEyeMaterial(), makeEyeMaterial()], [])
  const eyeGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const motes = useMemo(makeMotes, [])
  const colliders = useMemo(() => {
    const tri = (g: THREE.BufferGeometry) => {
      const ni = g.index ? g.toNonIndexed() : g
      const v = new Float32Array(ni.attributes.position.array)
      const i = new Uint32Array(v.length / 3).map((_, k) => k)
      if (ni !== g) ni.dispose()
      return [v, i] as [Float32Array, Uint32Array]
    }
    return { lid: tri(built.lidG), shell: tri(built.shellG) }
  }, [built])
  useEffect(
    () => () => {
      for (const g of [built.tubeG, built.shellG, built.lidG, built.rubble, creature.body, creature.skull, eyeGeo, motes.geometry]) g.dispose()
      for (const m of [rock, lidMat, skin, ...eyeMats, motes.material as THREE.Material]) m.dispose()
    },
    [built, creature, rock, lidMat, skin, eyeMats, eyeGeo, motes],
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
    const wakeAt = m.p.clone().addScaledVector(m.along, -6).addScaledVector(m.up, 0.9)
    const wf = m.along.clone().negate()
    const wq = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(wf, m.up, new THREE.Vector3().crossVectors(wf, m.up)))
    return { p: at.p, up: at.up, q, wakeAt, wq }
  }, [])

  const lamp = useRef<THREE.SpotLight>(null)
  const lampTarget = useMemo(() => new THREE.Object3D(), [])
  const fig = useRef<THREE.Group>(null)
  const headRef = useRef<THREE.Group>(null)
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
    creatureU.uT.value = t
    const P = pose.current
    // How deep in the cave the rover is: on the passage, past the mouth, faded in over the first metres.
    let inside = 0,
      along = -1
    if (P.ready) {
      const d = tmp.v.copy(P.position).sub(CENTRE).normalize()
      const l = localOf(d.x, d.y, d.z)
      if (l) {
        const n = nearestOnTube(l[0], l[1])
        along = n.i
        if (n.d < n.w + 0.6) inside = THREE.MathUtils.clamp((n.i - MOUTH + 0.1) / 0.7, 0, 1)
      }
    }
    cinema.cave += (inside - cinema.cave) * (1 - Math.exp(-dt * 1.2))
    cinema.wants.cave = cinema.cave > 0.3 ? 0.6 : 0

    // The headlamp.
    const L = lamp.current
    const lampK = THREE.MathUtils.clamp((cinema.cave - 0.05) / 0.4, 0, 1)
    if (L && P.ready) {
      L.intensity = 170 * lampK * (1 + 0.03 * Math.sin(t * 37) * lampK)
      L.position.copy(P.position).addScaledVector(P.frame.up, 1.35).addScaledVector(P.forward, 1.6)
      lampTarget.position.copy(L.position).addScaledVector(P.forward, 10).addScaledVector(P.frame.up, -1.4)
      lampTarget.updateMatrixWorld()
      const bm = beam.current
      if (bm) {
        bm.position.copy(L.position)
        bm.lookAt(lampTarget.position)
        bm.scale.setScalar(lampK > 0.01 ? 1 : 1e-6)
        beamMat.uniforms.uK.value = lampK
      }
      const mu = (motes.material as THREE.ShaderMaterial).uniforms
      mu.uLamp.value.copy(L.position)
      mu.uDir.value.copy(lampTarget.position).sub(L.position).normalize()
      mu.uK.value = lampK
      mu.uT.value = t
    }

    // ── The encounter ──
    const g = fig.current,
      hd = headRef.current
    if (!g || !hd) return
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
    creatureU.uFade.value = fade
    g.visible = fade > 0.001
    g.position.copy(spot.p)
    g.quaternion.copy(spot.q)
    g.scale.set(1.15, 1.15 * (1 + 0.008 * Math.sin(t * 1.3)), 1.15)
    tmp.v.copy(camera.position).sub(g.position).applyQuaternion(tmp.q.copy(spot.q).invert())
    const yawTo = Math.atan2(tmp.v.x, tmp.v.z)
    const watch = s.phase === 'encounter' || s.phase === 'trip' ? 1 : 0.35
    hd.rotation.y += (THREE.MathUtils.clamp(yawTo, -1, 1) * watch - hd.rotation.y) * (1 - Math.exp(-dt * 1.6))
    hd.rotation.z = (s.phase === 'encounter' ? 0.22 : 0.08) * Math.sin(t * 0.4)
    // Eyes: seen in the dark from far down the passage (dim), flaring in the encounter; blinking.
    enc.current.blink -= dt
    if (enc.current.blink < -0.15) enc.current.blink = 2.5 + Math.random() * 3
    const open = enc.current.blink < 0 ? Math.abs(Math.cos((enc.current.blink / 0.15) * Math.PI)) : 1
    const eyeK = (along > MOUTH + 1.2 && present ? 1.2 : 0) * (s.phase === 'encounter' ? 2.2 : 1) * fade
    for (const m of eyeMats) {
      m.uniforms.uOpen.value = open
      m.uniforms.uK.value = eyeK
      m.uniforms.uT.value = t
    }
    // The eye is drawn to it while it is there.
    if (s.phase === 'encounter') {
      s.look.at.copy(spot.p).addScaledVector(spot.up, 2.2)
      s.look.w = Math.min(0.75, s.t / 1.2)
      s.look.fov = 44
    } else if (s.phase === 'trip') s.look.w = Math.max(0, 0.75 - s.t / 3)
  })

  return (
    <>
      <mesh geometry={built.tubeG} material={rock} castShadow receiveShadow />
      <mesh geometry={built.shellG} material={rock} castShadow receiveShadow />
      <mesh geometry={built.rubble} material={rock} castShadow receiveShadow />
      <mesh geometry={built.lidG} material={lidMat} receiveShadow />
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={colliders.lid} />
        <TrimeshCollider args={colliders.shell} />
      </RigidBody>
      <primitive object={motes} />
      <group ref={fig}>
        <mesh geometry={creature.body} material={skin} castShadow />
        <group ref={headRef} position={[0, 2.32, 0.04]}>
          <mesh geometry={creature.skull} material={skin} castShadow />
          {[-1, 1].map((sg) => (
            <mesh
              key={sg}
              geometry={eyeGeo}
              material={eyeMats[sg < 0 ? 0 : 1]}
              position={[sg * 0.075, 0.03, 0.205]}
              rotation={[0, sg * 0.25, sg * -0.35]}
              scale={[0.11, 0.05, 1]}
              renderOrder={20}
            />
          ))}
        </group>
      </group>
      <mesh ref={beam} geometry={beamGeo} material={beamMat} renderOrder={21} frustumCulled={false} scale={1e-6} />
      <primitive object={lampTarget} />
      <spotLight ref={lamp} target={lampTarget} color="#ffd39a" intensity={0} distance={42} angle={0.5} penumbra={0.55} decay={1.6} />
    </>
  )
}
