import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { EARTH_DIR, skyDir } from '../world/constants'
import { NOISE_GLSL } from '../../shaders/common'
import { GPU } from '../../app/gpu'
import { revealUniforms } from '../reveal/reveal'
import { skyFrame } from '../world/skyFrame'
import { fly } from '../../systems/flight/flight'
import { flag } from '../../stores/profileFlags'
import { buildFleet } from './fleet'

/**
 * The mothership: a deep-space station hanging in the sky, half veiled in a bank of nebular cloud.
 *
 * Real size (model metres): a habitat ring 3.5 km across, spinning slowly about a 1.2 km core sphere,
 * on a 3.7 km spine with engines aft and a hangar forward. It is drawn at DRAW_DISTANCE, scaled down so it
 * subtends what it would at TRUE_DISTANCE (~22° of sky): near enough for the depth buffer to keep its
 * parts apart, and it rides with the sky (Sky.tsx), so it never comes closer.
 *
 * Alive: the ring turns (one turn in ~4 min), running lights blink, the core's belt and the engines
 * breathe, windows come and go, two searchlights sweep down through the cloud, and shuttles come and go
 * from the hangar. The cloud drifts and churns.
 */
const TRUE_DISTANCE = 9500
const DRAW_DISTANCE = 1500
const SCALE = DRAW_DISTANCE / TRUE_DISTANCE
/** Where it hangs: elevation, and azimuth from Earth's (degrees). */
const PLACE = { el: 27, dazFromEarth: -52 }
const HI = GPU.dedicated

// ── Geometry kit: every part merged into a few meshes (one draw each), with a tone and a window mask ──
type Kind = 'hull' | 'ring' | 'glow' | 'warm'
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

class Kit {
  parts: Record<Kind, THREE.BufferGeometry[]> = { hull: [], ring: [], glow: [], warm: [] }
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  add(
    kind: Kind,
    g: THREE.BufferGeometry,
    pos: THREE.Vector3 | [number, number, number] = [0, 0, 0],
    q?: THREE.Quaternion,
    tone = 1,
    win = 0,
    scale?: THREE.Vector3,
  ) {
    const p = Array.isArray(pos) ? new THREE.Vector3(...pos) : pos
    let geo = g.index ? g.toNonIndexed() : g
    if (geo === g) geo = g.clone()
    g.dispose()
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
    const n = geo.attributes.position.count
    geo.setAttribute('aTone', new THREE.BufferAttribute(new Float32Array(n).fill(tone), 1))
    geo.setAttribute('aWin', new THREE.BufferAttribute(new Float32Array(n).fill(win), 1))
    this.m.compose(p, q ?? this.q.identity(), scale ?? new THREE.Vector3(1, 1, 1))
    geo.applyMatrix4(this.m)
    this.parts[kind].push(geo)
  }
  /** A box standing on a surface: its base at p, its +y along n, turned by `spin` about n. */
  onSurface(kind: Kind, p: THREE.Vector3, n: THREE.Vector3, w: number, h: number, d: number, spin: number, tone = 1, win = 0) {
    const q = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin))
    this.add(kind, new THREE.BoxGeometry(w, h, d), p.clone().addScaledVector(n, h / 2 - 2), q, tone, win)
  }
  merged() {
    const out: Partial<Record<Kind, THREE.BufferGeometry>> = {}
    for (const k of Object.keys(this.parts) as Kind[]) {
      if (!this.parts[k].length) continue
      out[k] = mergeGeometries(this.parts[k])!
      for (const g of this.parts[k]) g.dispose()
    }
    return out
  }
}
const qAxis = (ax: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(ax, a)
const X = new THREE.Vector3(1, 0, 0)
const Z = new THREE.Vector3(0, 0, 1)
/** Lathe geometry (about y) turned to revolve about x. */
const latheX = (pts: THREE.Vector2[], seg: number, flip = false) => {
  const g = new THREE.LatheGeometry(pts, seg)
  g.rotateZ(flip ? Math.PI / 2 : -Math.PI / 2)
  return g
}

// The spine's section (half-width w across z, half-height h in y) along x, a superellipse.
const AFT = -1700,
  NOSE = 2050
function spineSection(x: number) {
  let w = 170,
    h = 120
  if (x > 1150) {
    const u = (x - 1150) / (NOSE - 1150)
    w *= Math.pow(1 - u, 0.6) * 0.98 + 0.02
    h *= Math.pow(1 - u, 0.8) * 0.96 + 0.04
  }
  if (x < -1500) {
    const u = (x + 1500) / (AFT + 1500)
    w *= 1 - 0.15 * u
    h *= 1 - 0.15 * u
  }
  return { w, h }
}
function spineLoft(rings: number, seg: number) {
  const pos: number[] = [],
    idx: number[] = []
  const n = 3.2
  for (let i = 0; i <= rings; i++) {
    const x = AFT + ((NOSE - AFT) * i) / rings
    const { w, h } = spineSection(x)
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const c = Math.cos(a),
        s = Math.sin(a)
      pos.push(x, h * Math.sign(s) * Math.pow(Math.abs(s), 2 / n), w * Math.sign(c) * Math.pow(Math.abs(c), 2 / n))
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + 1,
        c = a + seg + 1,
        d = c + 1
      idx.push(a, b, c, b, d, c)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
/** A rounded-rectangle profile (r from r0 to r1, y ±hw), closed, for lathing. */
function roundRect(r0: number, r1: number, hw: number, rad: number, per = 6) {
  const pts: THREE.Vector2[] = []
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= per; i++) {
      const a = a0 + (i / per) * (Math.PI / 2)
      pts.push(new THREE.Vector2(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad))
    }
  }
  corner(r1 - rad, -hw + rad, -Math.PI / 2)
  corner(r1 - rad, hw - rad, 0)
  corner(r0 + rad, hw - rad, Math.PI / 2)
  corner(r0 + rad, -hw + rad, Math.PI)
  pts.push(pts[0].clone())
  return pts
}

const RING_R0 = 1480,
  RING_R1 = 1760,
  RING_HW = 120,
  CORE_R = 600
const HANGAR_X = 1180

/**
 * Its place and attitude in the sky: centre on the sky sphere, the spine across the line of sight at ~35°,
 * a few degrees of roll and pitch (nothing in space is level). Also the camera's direction and sky-up in
 * the ship's own frame (to lay out the cloud and the shuttles' runs, and put the hangar on the near flank).
 */
const PLACEMENT = (() => {
  const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
  const d = skyDir((PLACE.el * Math.PI) / 180, earthAz + (PLACE.dazFromEarth * Math.PI) / 180)
  const pos = d.clone().multiplyScalar(DRAW_DISTANCE)
  const up0 = new THREE.Vector3(0, 1, 0)
  const across = new THREE.Vector3().crossVectors(up0, d).normalize()
  const xAxis = across.clone().multiplyScalar(Math.cos(0.62)).addScaledVector(d, Math.sin(0.62)).normalize()
  xAxis.applyQuaternion(new THREE.Quaternion().setFromAxisAngle(d, 0.1))
  const yAxis = up0.clone().addScaledVector(xAxis, -up0.dot(xAxis)).normalize().applyAxisAngle(xAxis, -0.12)
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis)
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis))
  const inv = q.clone().invert()
  const toCam = pos.clone().negate().normalize().applyQuaternion(inv)
  const up = up0.clone().applyQuaternion(inv)
  return { pos, q, toCam, up, side: Math.sign(toCam.z) || 1 }
})()
/** The mothership's direction in the sky's own frame (Sky.tsx turns it with skyFrame.q). */
export const MOTHERSHIP_DIR = PLACEMENT.pos.clone().normalize()
const HS = PLACEMENT.side // (the hangar's flank: the one facing us)
/** Just outside the hangar's mouth (ship metres), and the way out of it: where the rocket docks. */
const HANGAR_MOUTH = new THREE.Vector3(HANGAR_X, -10, HS * (spineSection(HANGAR_X).w + 150))
const HANGAR_OUT = new THREE.Vector3(0, 0, HS)
/** The hangar's mouth in the world, while the rocket flies (fly.anchor set; rocket/Rocket.tsx docks there), and
 *  the direction out of it; null when the mothership is only a picture in the sky. */
export function hangarWorld(out: THREE.Vector3, dir?: THREE.Vector3) {
  if (!fly.anchor) return null
  if (dir) dir.copy(HANGAR_OUT).applyQuaternion(PLACEMENT.q).applyQuaternion(skyFrame.q)
  return out.copy(HANGAR_MOUTH).applyQuaternion(PLACEMENT.q).applyQuaternion(skyFrame.q).add(fly.anchor)
}

function buildMothership() {
  seed = 7
  const core = new Kit() // (fixed: spine, core sphere, engines)
  const ring = new Kit() // (spins about x)
  const segs = HI ? 1 : 0.6

  // ── The habitat ring: a thick rounded box section, an inner rail ring, plates, ribs, spokes, hub ──
  ring.add('ring', latheX(roundRect(RING_R0, RING_R1, RING_HW, 40, 8), Math.round(420 * segs)), [0, 0, 0], undefined, 1, 1)
  ring.add('ring', latheX(roundRect(1330, 1390, 60, 18, 4), Math.round(360 * segs)), [-60, 0, 0], undefined, 0.75, 0)
  ring.add('ring', latheX(roundRect(1330, 1390, 60, 18, 4), Math.round(360 * segs)), [60, 0, 0], undefined, 0.75, 0)
  ring.add('glow', latheX(roundRect(1462, 1478, 12, 4, 2), Math.round(360 * segs)), [0, 0, 0]) // (the inner face's light strip)
  const PLATES = 220
  for (let i = 0; i < PLATES; i++) {
    const a = (i / PLATES) * Math.PI * 2
    const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a))
    const qa = qAxis(X, a)
    // Outer face: armour plates of varying height and width; side faces: stacked deck modules (windowed).
    if (rnd() < 0.85)
      ring.add(
        'ring',
        new THREE.BoxGeometry(150 + rnd() * 90, 10 + rnd() * 26, 40 + rnd() * 20),
        dir.clone().multiplyScalar(RING_R1 + 6),
        qa,
        0.65 + rnd() * 0.5,
        0,
      )
    for (const s of [-1, 1])
      if (rnd() < 0.7) {
        const r = RING_R0 + 40 + rnd() * (RING_R1 - RING_R0 - 80)
        ring.add(
          'ring',
          new THREE.BoxGeometry(14 + rnd() * 22, 30 + rnd() * 80, 30 + rnd() * 30),
          dir
            .clone()
            .multiplyScalar(r)
            .add(new THREE.Vector3(s * (RING_HW + 6), 0, 0)),
          qa,
          0.55 + rnd() * 0.5,
          1,
        )
      }
    if (i % 5 === 0) ring.add('hull', new THREE.BoxGeometry(2 * RING_HW + 30, 24, 18), dir.clone().multiplyScalar(RING_R1 + 10), qa, 0.4) // (ribs)
    if (i % 4 === 0)
      for (const s of [-60, 60])
        ring.add(
          'hull',
          new THREE.BoxGeometry(14, 120, 14),
          dir
            .clone()
            .multiplyScalar(1420)
            .add(new THREE.Vector3(s, 0, 0)),
          qa,
          0.4,
        ) // (rail struts)
  }
  // Four spokes from the hub to the ring, each a box beam with a truss and a lift car's track.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a))
    const qa = qAxis(X, a)
    const r0 = CORE_R + 40,
      r1 = 1340
    ring.add('ring', new THREE.BoxGeometry(70, r1 - r0, 50), dir.clone().multiplyScalar((r0 + r1) / 2), qa, 0.8, 1)
    for (let r = r0 + 30; r < r1; r += 45) ring.add('hull', new THREE.BoxGeometry(96, 10, 70), dir.clone().multiplyScalar(r), qa, 0.35)
    ring.add(
      'warm',
      new THREE.BoxGeometry(8, r1 - r0, 8),
      dir
        .clone()
        .multiplyScalar((r0 + r1) / 2)
        .add(new THREE.Vector3(38, 0, 0)),
      qa,
    )
  }
  // The hub: a belt round the core's equator (the ring's bearing), with a pulsing blue band.
  ring.add('hull', new THREE.TorusGeometry(CORE_R + 22, 34, 24, Math.round(256 * segs)), [0, 0, 0], qAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2), 0.55)
  ring.add('glow', new THREE.TorusGeometry(CORE_R + 58, 5, 8, Math.round(256 * segs)), [0, 0, 0], qAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2))

  // ── The core sphere: paneled, banded, studded with modules; collars where the spine passes through ──
  core.add('hull', new THREE.SphereGeometry(CORE_R, Math.round(220 * segs), Math.round(140 * segs)), [0, 0, 0], undefined, 0.95, 1)
  for (const x of [-420, -250, 250, 420]) {
    const r = Math.sqrt(CORE_R * CORE_R - x * x) + 4
    core.add('hull', new THREE.TorusGeometry(r, 9, 10, Math.round(220 * segs)), [x, 0, 0], qAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2), 0.5)
  }
  for (const s of [-1, 1]) {
    core.add('hull', new THREE.CylinderGeometry(250, 280, 160, Math.round(96 * segs) + 8), [s * 560, 0, 0], qAxis(Z, Math.PI / 2), 0.7, 0)
    core.add('hull', new THREE.TorusGeometry(268, 14, 10, Math.round(128 * segs)), [s * 640, 0, 0], qAxis(new THREE.Vector3(0, 1, 0), Math.PI / 2), 0.45)
  }
  const MODS = HI ? 1100 : 500
  for (let i = 0; i < MODS; i++) {
    const n = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1)
    if (n.lengthSq() > 1 || n.lengthSq() < 0.01) continue
    n.normalize()
    if (Math.abs(n.x) > 0.62 || Math.abs(n.x * CORE_R) < 50) continue // (the collars, the belt)
    const big = rnd() < 0.15
    core.onSurface(
      'hull',
      n.clone().multiplyScalar(CORE_R),
      n,
      big ? 60 + rnd() * 60 : 16 + rnd() * 34,
      big ? 14 + rnd() * 20 : 5 + rnd() * 14,
      big ? 40 + rnd() * 50 : 12 + rnd() * 30,
      Math.round(rnd() * 4) * (Math.PI / 2) + (n.x > 0 ? 0.0 : 0),
      0.5 + rnd() * 0.6,
      rnd() < 0.3 ? 1 : 0,
    )
  }
  // Observation deck: a glazed blister on the core's top, and masts top and bottom.
  core.add('hull', new THREE.SphereGeometry(150, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), [0, CORE_R - 40, 0], undefined, 0.9, 1)
  for (const s of [-1, 1]) {
    core.add('hull', new THREE.CylinderGeometry(6, 14, 420, 12), [0, s * (CORE_R + 180), 0], undefined, 0.5)
    core.add('hull', new THREE.CylinderGeometry(4, 8, 260, 10), [40, s * (CORE_R + 110), 30], undefined, 0.5)
  }

  // ── The spine, through the core: lofted hull, layered decks top and bottom, side armour, fins ──
  core.add('hull', spineLoft(Math.round(260 * segs), Math.round(96 * segs)), [0, 0, 0], undefined, 0.9, 1)
  core.add(
    'hull',
    new THREE.CylinderGeometry(1, 1, 30, 64),
    [AFT, 0, 0],
    qAxis(Z, Math.PI / 2),
    0.4,
    0,
    new THREE.Vector3(spineSection(AFT).h * 1.16, 1, spineSection(AFT).w * 1.16),
  ) // (the aft plate)
  for (let x = AFT + 60; x < 1900; x += 34) {
    if (Math.abs(x) < 680) continue
    const { w, h } = spineSection(x)
    if (w < 30) continue
    for (const s of [-1, 1]) {
      // Decks: stacked blocks, narrower as they rise — the layered superstructure.
      if (rnd() < 0.75) {
        let y = s * (h - 8)
        let ww = w * (0.55 + rnd() * 0.35)
        for (let lvl = 0; lvl < 1 + Math.floor(rnd() * 3); lvl++) {
          const hh = 14 + rnd() * 30
          core.add('hull', new THREE.BoxGeometry(30 + rnd() * 50, hh, ww * 2), [x, y + (s * hh) / 2, 0], undefined, 0.55 + rnd() * 0.5, rnd() < 0.5 ? 1 : 0)
          y += s * hh
          ww *= 0.55 + rnd() * 0.3
          if (ww < 20) break
        }
      }
      // Side armour and windowed pods along the flanks.
      if (rnd() < 0.6)
        core.add(
          'hull',
          new THREE.BoxGeometry(30 + rnd() * 70, h * (0.4 + rnd() * 0.6), 14 + rnd() * 16),
          [x, (rnd() - 0.5) * h * 0.6, s * (w - 2)],
          undefined,
          0.5 + rnd() * 0.5,
          1,
        )
    }
  }
  // Fins and sensor masts on the spine.
  for (const x of [-1250, -900, 1350, 1650]) {
    const { h } = spineSection(x)
    core.add('hull', new THREE.BoxGeometry(160, 120, 8), [x, h + 60, 0], undefined, 0.6)
    core.add('hull', new THREE.CylinderGeometry(3, 6, 220, 8), [x + 40, h + 150, 0], undefined, 0.5)
  }
  core.add('hull', new THREE.CylinderGeometry(2, 6, 360, 8), [NOSE + 140, 0, 0], qAxis(Z, Math.PI / 2), 0.5) // (the nose probe)

  // The hangar: a bay on the starboard flank forward, its mouth a dark recess framed in light.
  const hw = spineSection(HANGAR_X).w
  core.add('hull', new THREE.BoxGeometry(340, 150, 90), [HANGAR_X, -10, HS * (hw + 10)], undefined, 0.7)
  core.add('hull', new THREE.BoxGeometry(290, 104, 6), [HANGAR_X, -10, HS * (hw + 57)], undefined, 0.04)
  for (const y of [-64, 44]) core.add('warm', new THREE.BoxGeometry(292, 5, 5), [HANGAR_X, y, HS * (hw + 60)])
  for (const x of [-147, 147]) core.add('warm', new THREE.BoxGeometry(5, 110, 5), [HANGAR_X + x, -10, HS * (hw + 60)])
  for (let i = 0; i < 9; i++) core.add('warm', new THREE.BoxGeometry(10, 3, 3), [HANGAR_X - 120 + i * 30, -60, HS * (hw + 62)]) // (the deck's lead-in lights)

  // ── Engines: four bells in a housing at the aft plate, their throats glowing blue ──
  core.add(
    'hull',
    new THREE.CylinderGeometry(1, 1, 140, 64, 1),
    [AFT - 40, 0, 0],
    qAxis(Z, Math.PI / 2),
    0.45,
    0,
    new THREE.Vector3(spineSection(AFT).h * 1.1, 1, spineSection(AFT).w * 1.05),
  )
  const bellProf: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const u = i / 24
    bellProf.push(new THREE.Vector2(26 + 50 * Math.pow(u, 0.7), u * 150))
  }
  const ENGINES: [number, number][] = [
    [62, 82],
    [62, -82],
    [-62, 82],
    [-62, -82],
  ]
  for (const [y, z] of ENGINES) {
    core.add('hull', latheX(bellProf, 64, true), [AFT - 100, y, z], undefined, 0.3)
    core.add('glow', new THREE.CircleGeometry(30, 32), [AFT - 112, y, z], qAxis(new THREE.Vector3(0, 1, 0), -Math.PI / 2))
  }

  return { core: core.merged(), ring: ring.merged() }
}

/** The running lights: points on the ring's rim and the spine's edges; each blinks on its own beat. */
function buildLights() {
  const pos: number[] = [],
    col: number[] = [],
    ph: number[] = [],
    spin: number[] = []
  const add = (p: THREE.Vector3, c: [number, number, number], phase: number, onRing: number) => {
    pos.push(p.x, p.y, p.z)
    col.push(...c)
    ph.push(phase)
    spin.push(onRing)
  }
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * Math.PI * 2
    for (const s of [-1, 1])
      add(new THREE.Vector3(s * (RING_HW + 2), Math.cos(a) * (RING_R1 + 4), Math.sin(a) * (RING_R1 + 4)), s > 0 ? [1, 0.25, 0.2] : [0.4, 0.7, 1], i * 0.37, 1)
  }
  for (let x = AFT; x < NOSE; x += 70) {
    const { w, h } = spineSection(x)
    add(new THREE.Vector3(x, h + 2, w * 0.7), [1, 0.85, 0.6], x * 0.004, 0)
    add(new THREE.Vector3(x, h + 2, -w * 0.7), [1, 0.85, 0.6], x * 0.004 + 0.5, 0)
  }
  for (const s of [-1, 1]) add(new THREE.Vector3(0, s * (CORE_R + 395), 0), [1, 0.15, 0.1], 0, 0)
  add(new THREE.Vector3(NOSE + 320, 0, 0), [1, 0.15, 0.1], 0.5, 0)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(ph, 1))
  g.setAttribute('aSpin', new THREE.Float32BufferAttribute(spin, 1))
  return g
}

const MS_GLSL = /* glsl */ `
uniform float uT; uniform float uRevealSky;
varying vec3 vMP; varying vec3 vMN; varying float vTone; varying float vWin;
${NOISE_GLSL}
// Panels from object-space position and normal: a triplanar grid of plates, each its own shade, and rows of
// lit windows on the windowed parts (some dark, some coming and going).
vec2 panelUV(vec3 p, vec3 n) {
  vec3 a = abs(n);
  return a.x > a.y && a.x > a.z ? p.yz : (a.y > a.z ? p.xz : p.xy);
}
float panelTone(vec3 p, vec3 n) {
  vec2 uv = panelUV(p, n) / vec2(46.0, 28.0);
  vec2 c = floor(uv), f = fract(uv);
  float t = 0.82 + 0.3 * hash12(c);
  float e = min(min(f.x, 1.0 - f.x) * 46.0, min(f.y, 1.0 - f.y) * 28.0);
  return t * mix(0.78, 1.0, smoothstep(0.6, 2.2, e));
}
float windows(vec3 p, vec3 n) {
  vec2 uv = panelUV(p, n) / vec2(9.0, 16.0);
  vec2 c = floor(uv), f = fract(uv);
  float lit = step(0.78, hash12(floor(c / vec2(6.0, 1.0)) + 3.1)); // (runs of windows, lit or dark)
  float blink = step(0.04, fract(hash12(c * 0.37) + uT * 0.011 * (0.5 + hash12(c)))); // (a few go dark, now and then)
  float shape = step(0.2, f.x) * step(f.x, 0.8) * step(0.38, f.y) * step(f.y, 0.62);
  // Where a window is smaller than a pixel, its average (no sparkle as it moves).
  float fw = max(max(fwidth(uv.x), fwidth(uv.y)), 1e-4);
  shape = mix(shape, 0.09, smoothstep(0.25, 0.9, fw));
  return lit * blink * shape;
}
`

function makeMaterials() {
  const hull = (key: string) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x8d9198, roughness: 0.55, metalness: 0.6 })
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = msTime
      sh.uniforms.uRevealSky = revealUniforms.uRevealSky
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aTone; attribute float aWin; varying vec3 vMP; varying vec3 vMN; varying float vTone; varying float vWin;',
        )
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMP = position; vMN = normal; vTone = aTone; vWin = aWin;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + MS_GLSL)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\ndiffuseColor.rgb *= vTone * panelTone(vMP, normalize(vMN)) * (0.9 + 0.2 * vnoise3(vMP * 0.004));',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
float w = vWin * windows(vMP, normalize(vMN));
totalEmissiveRadiance += vec3(1.0, 0.66, 0.32) * w * 2.2;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
// Seen through the nebula's thin gas: a cold veil over the hull (lights burn through it).
// Aerial depth: the farther parts sink further into the nebula's teal-indigo (lunar noir, world/cinema.ts),
// so the ship sits in the sky instead of on it; the lit windows burn through.
float hz = 0.2 + 0.32 * smoothstep(1350.0, 1800.0, length(vViewPosition));
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.03, 0.045, 0.08), hz * (1.0 - 0.6 * w));
gl_FragColor.rgb *= uRevealSky;`,
        )
    }
    m.customProgramCacheKey = () => key
    return m
  }
  return {
    hull: hull('ms-hull'),
    ring: hull('ms-ring'),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.4, 4), toneMapped: false }),
    warm: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 1.2), toneMapped: false }),
  }
}
const msTime = { value: 0 }

/** The cloud: soft billboards of churning noise, a bank below and in front of the ship and wisps round it. */
/**
 * The nebula behind it: a few very large, faint billboards of glowing gas (added light), teal into indigo
 * with a violet edge, so the ship stands silhouetted against a glow as in the reference paintings.
 */
function buildGlow(toCam: THREE.Vector3, up: THREE.Vector3) {
  const side = new THREE.Vector3().crossVectors(up, toCam).normalize()
  const centre: number[] = [],
    corner: number[] = [],
    size: number[] = [],
    sd: number[] = [],
    idx: number[] = []
  const N = 6
  for (let i = 0; i < N; i++) {
    const p = new THREE.Vector3()
      .addScaledVector(side, (rnd() - 0.5) * 4000)
      .addScaledVector(up, (rnd() - 0.35) * 2600)
      .addScaledVector(toCam, -3500 - rnd() * 2500)
    const sz = 3200 + rnd() * 2600
    const r = rnd() * 100
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centre.push(p.x, p.y, p.z)
      corner.push(cx, cy)
      size.push(sz)
      sd.push(r)
    }
    const b = i * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3))
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sd, 1))
  g.setIndex(idx)
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: msTime, uRevealSky: revealUniforms.uRevealSky },
    vertexShader: /* glsl */ `attribute vec2 aCorner; attribute float aSize; attribute float aSeed; varying vec2 vUv; varying float vSeed;
void main() { float sc = length(modelMatrix[0].xyz); vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xy += aCorner * aSize * sc; vUv = aCorner; vSeed = aSeed; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform float uRevealSky; varying vec2 vUv; varying float vSeed;
${NOISE_GLSL}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p * 2.07 + 5.3; a *= 0.5; } return s; }
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  vec3 q = vec3(vUv * 1.3 + vSeed, vSeed + uT * 0.004);
  float d = fbm(q + fbm(q * 1.7) * 1.4);
  float gas = smoothstep(0.35, 0.85, d) * pow(1.0 - r * r, 2.0);
  vec3 c = mix(vec3(0.05, 0.16, 0.20), vec3(0.10, 0.10, 0.26), smoothstep(0.4, 0.8, d));
  c = mix(c, vec3(0.22, 0.09, 0.26), smoothstep(0.7, 0.95, d) * 0.6);
  gl_FragColor = vec4(c * gas * 0.55 * uRevealSky, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 899
  return mesh
}

function buildCloud(toCam: THREE.Vector3, up: THREE.Vector3) {
  const side = new THREE.Vector3().crossVectors(up, toCam).normalize()
  const n = HI ? 72 : 40
  const centre: number[] = [],
    corner: number[] = [],
    size: number[] = [],
    sd: number[] = [],
    idx: number[] = []
  for (let i = 0; i < n; i++) {
    const bank = i < n * 0.6
    // The bank: under the ship and reaching up in front of its lower half. Wisps: round the sides and
    // behind, only the odd thin one across its face.
    const lat = (rnd() - 0.5) * (bank ? 6400 : 6000)
    const p = new THREE.Vector3()
      .addScaledVector(side, bank || Math.abs(lat) > 1700 ? lat : lat + Math.sign(lat || 1) * 1700)
      .addScaledVector(up, bank ? -900 - rnd() * 1200 : (rnd() - 0.45) * 3200)
      .addScaledVector(toCam, bank ? (rnd() - 0.2) * 2600 : -600 - rnd() * 2400)
    // (many smaller puffs, stacked in depth, rather than a few big sheets: the gas has body)
    const s = bank ? 750 + rnd() * 1000 : 420 + rnd() * 700
    const r = rnd() * 100
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      centre.push(p.x, p.y, p.z)
      corner.push(cx, cy)
      size.push(s)
      sd.push(r)
    }
    const b = i * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(centre, 3))
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2))
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1))
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(sd, 1))
  g.setIndex(idx)
  const m = new THREE.ShaderMaterial({
    uniforms: { uT: msTime, uRevealSky: revealUniforms.uRevealSky, uSun: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: /* glsl */ `
attribute vec2 aCorner; attribute float aSize; attribute float aSeed; uniform float uT;
varying vec2 vUv; varying float vSeed; varying float vFade; varying vec3 vWorldDir; varying vec2 vToShip; varying float vShipNear;
void main() {
  float sc = length(modelMatrix[0].xyz);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // The ship (the model's origin) on this puff's plane: which way its light comes from, how near it is.
  vec4 sv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 toS = sv.xy - mv.xy;
  vShipNear = exp(-length(toS) / (2600.0 * sc));
  // Slow drift sideways and a slow turn, each cloud its own.
  float a = uT * 0.004 * (fract(aSeed * 7.1) - 0.5) + aSeed;
  mat2 R = mat2(cos(a), -sin(a), sin(a), cos(a));
  mv.xy += (R * aCorner) * aSize * sc;
  mv.x += sin(uT * 0.01 + aSeed) * 60.0 * sc;
  vToShip = normalize(toS + 1e-4);
  vUv = aCorner; vSeed = aSeed;
  vFade = smoothstep(40.0, 400.0, -mv.z); // (never a sheet across the lens)
  vWorldDir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz; // (the view matrix's rotation, transposed: back to world)
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform float uT; uniform float uRevealSky; uniform vec3 uSun;
varying vec2 vUv; varying float vSeed; varying float vFade; varying vec3 vWorldDir; varying vec2 vToShip; varying float vShipNear;
${NOISE_GLSL}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise3(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  vec3 q = vec3(vUv * 1.6 + vSeed, uT * 0.012 + vSeed);
  float warp = fbm(q * 1.3);
  float d = fbm(q * 1.1 + warp * 1.6);
  float dens = smoothstep(0.42, 0.82, d) * pow(1.0 - r * r, 1.6);
  if (dens < 0.004) discard;
  // Self-shadowing: step toward the light (the ship's, and the Sun's way) — gas thicker that way shades
  // this point. Dense cores go dark; thin edges facing the light glow silver.
  vec2 lu = normalize(vToShip + vec2(0.0, 0.35));
  float dl = fbm(vec3(q.xy + lu * 0.22, q.z) * 1.1 + warp * 1.6);
  float shade = clamp(1.0 - (dl - d) * 4.0, 0.15, 1.6);
  float edge = 1.0 - smoothstep(0.2, 0.75, dens);
  float toward = max(dot(normalize(vWorldDir), uSun), 0.0);
  vec3 deep = vec3(0.012, 0.016, 0.03);
  // Lit gas drifting between cold cobalt and a dusty magenta-pink across the cloud (by its own warp: no
  // extra noise), as in a long exposure of an emission nebula.
  vec3 lit = mix(vec3(0.22, 0.29, 0.47), vec3(0.42, 0.23, 0.37), smoothstep(0.38, 0.62, warp)) * (0.4 + 0.6 * toward);
  vec3 c = mix(deep, lit, clamp(shade * 0.55 * (0.35 + 0.65 * edge), 0.0, 1.0));
  c += vec3(0.75, 0.78, 0.85) * edge * smoothstep(0.9, 1.4, shade) * 0.18; // (the silver lining)
  // Near the ship the gas holds its light: warm from its windows, cold blue from its engines and belt.
  c += (vec3(0.55, 0.34, 0.14) * 0.55 + vec3(0.12, 0.2, 0.4) * 0.35) * vShipNear * (0.4 + 0.6 * edge) * shade * 0.35;
  c += vec3(0.04, 0.03, 0.09) * (1.0 - dens);
  gl_FragColor = vec4(c * uRevealSky, dens * 0.8 * vFade * uRevealSky);
}`,
    transparent: true,
    depthWrite: false,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 905
  return mesh
}

/** A searchlight: a long cone from the core's underside, bright along its axis, fading with length. */
function makeBeamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uRevealSky: revealUniforms.uRevealSky, uK: { value: 1 } },
    vertexShader: /* glsl */ `varying float vL; varying vec3 vN; varying vec3 vV;
void main() { vL = -position.y / 2400.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uRevealSky; uniform float uK; varying float vL; varying vec3 vN; varying vec3 vV;
void main() { float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
  float a = core * (1.0 - vL) * smoothstep(0.0, 0.08, vL) * 0.16 * uK;
  gl_FragColor = vec4(vec3(0.75, 0.85, 1.0) * a * uRevealSky, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
}

/** A shuttle: a wedge hull with stubby wings and a blue engine; small beside the mothership (~90 m). */
function buildShuttle() {
  const k = new Kit()
  k.add('hull', new THREE.BoxGeometry(90, 14, 26), [0, 0, 0], undefined, 0.9)
  k.add('hull', new THREE.ConeGeometry(13, 40, 6), [65, 0, 0], qAxis(Z, -Math.PI / 2), 0.9)
  k.add('hull', new THREE.BoxGeometry(40, 3, 80), [-15, -2, 0], undefined, 0.6)
  k.add('glow', new THREE.BoxGeometry(4, 10, 20), [-46, 0, 0])
  k.add('warm', new THREE.BoxGeometry(12, 3, 27), [40, 5, 0])
  return k.merged()
}
type Run = { from: THREE.Vector3; to: THREE.Vector3; t0: number; dur: number; inbound: boolean }

export function Mothership() {
  const mats = useMemo(makeMaterials, [])
  const built = useMemo(buildMothership, [])
  const lights = useMemo(buildLights, [])
  const shuttleGeo = useMemo(buildShuttle, [])
  const beamMat = useMemo(makeBeamMaterial, [])
  const beamGeo = useMemo(() => new THREE.ConeGeometry(320, 2400, 48, 1, true).translate(0, -1200, 0), [])

  const place = PLACEMENT
  const glow = useMemo(() => {
    seed = 41
    return buildGlow(PLACEMENT.toCam, PLACEMENT.up)
  }, [])
  const cloud = useMemo(() => {
    seed = 99
    return buildCloud(place.toCam, place.up)
  }, [place])

  const lightMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uT: msTime, uRevealSky: revealUniforms.uRevealSky, uPx: { value: 1 }, uSpin: { value: 0 } },
        vertexShader: /* glsl */ `attribute float aPhase; attribute float aSpin; uniform float uT; uniform float uPx; uniform float uSpin; varying vec3 vC; varying float vB;
void main() {
  vec3 p = position;
  float a = uSpin * aSpin; float c = cos(a), s = sin(a);
  p.yz = mat2(c, s, -s, c) * p.yz; // (the ring's lights turn with it)
  vC = color;
  float k = fract(uT * 0.55 + aPhase);
  vB = 0.25 + 0.75 * (step(k, 0.06) + 0.6 * step(abs(k - 0.16), 0.03));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uPx * (1.6 + 2.6 * vB);
}`,
        fragmentShader: /* glsl */ `uniform float uRevealSky; varying vec3 vC; varying float vB;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(vC * vB * 3.0 * exp(-r * 3.0) * uRevealSky, 1.0); }`,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useEffect(
    () => () => {
      for (const g of [...Object.values(built.core), ...Object.values(built.ring), ...Object.values(shuttleGeo)]) g?.dispose()
      for (const m of Object.values(mats)) m.dispose()
      lights.dispose()
      lightMat.dispose()
      beamMat.dispose()
      beamGeo.dispose()
      glow.geometry.dispose()
      ;(glow.material as THREE.Material).dispose()
      cloud.geometry.dispose()
      ;(cloud.material as THREE.Material).dispose()
    },
    [built, mats, lights, lightMat, beamMat, beamGeo, cloud, glow, shuttleGeo],
  )

  // The fleet: ~100 craft to and from its bays (sky/fleet.ts) — the hangar most, the nose, the aft and the core's poles.
  const fleet = useMemo(() => {
    if (flag('nofleet')) return null
    const hw = spineSection(HANGAR_X).w
    return buildFleet(
      [
        { at: new THREE.Vector3(HANGAR_X, -10, HS * (hw + 120)), out: new THREE.Vector3(0, 0, HS), share: 5 },
        { at: new THREE.Vector3(NOSE + 250, 0, 0), out: new THREE.Vector3(1, 0, 0), share: 1.5 },
        { at: new THREE.Vector3(AFT - 300, 0, HS * 220), out: new THREE.Vector3(-1, 0, 0.4 * HS).normalize(), share: 1.5 },
        { at: new THREE.Vector3(0, CORE_R + 140, 0), out: new THREE.Vector3(0, 1, 0), share: 1 },
        { at: new THREE.Vector3(0, -CORE_R - 140, 0), out: new THREE.Vector3(0, -1, 0.3 * HS).normalize(), share: 1 },
      ],
      PLACEMENT.toCam,
      PLACEMENT.up,
      revealUniforms.uRevealSky,
    )
  }, [])
  useEffect(() => () => fleet?.dispose(), [fleet])

  const ringRef = useRef<THREE.Group>(null)
  const beams = useRef<(THREE.Group | null)[]>([])
  const shuttles = useRef<(THREE.Group | null)[]>([])
  const runs = useMemo<Run[]>(() => {
    const hangar = new THREE.Vector3(HANGAR_X, -10, HS * (spineSection(HANGAR_X).w + 70))
    const out: Run[] = []
    for (let i = 0; i < 4; i++) {
      // From well out to the side and nearer us, so each run crosses the view.
      const far = hangar
        .clone()
        .addScaledVector(PLACEMENT.toCam, 1400 + i * 300)
        .add(new THREE.Vector3(2600 - i * 1500, -400 + i * 260, HS * 2200))
      const inbound = i % 2 === 0
      out.push({ from: inbound ? far : hangar.clone(), to: inbound ? hangar.clone() : far, t0: i * 11, dur: 34 + i * 4, inbound })
    }
    return out
  }, [])
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion() }), [])
  const root = useRef<THREE.Group>(null)
  ;(window as unknown as { __mother?: unknown }).__mother = place

  useFrame(({ clock, gl, camera }) => {
    const t = clock.elapsedTime
    // Flying the rocket (rocket/Rocket.tsx), it has a true place, ~9.5 km off (fly.anchor): drawn where it is,
    // at its true size once within DRAW_DISTANCE, and beyond that pulled in to DRAW_DISTANCE and shrunk to match
    // (the same picture, the depth buffer kept). (The group rides with the sky, round the camera, turned by skyFrame.q.)
    const g = root.current
    if (g) {
      if (fly.anchor) {
        tmp.a.copy(fly.anchor).sub(camera.position)
        const d = Math.max(1, tmp.a.length())
        const draw = Math.min(d, DRAW_DISTANCE)
        tmp.a.multiplyScalar(draw / d).applyQuaternion(tmp.q.copy(skyFrame.q).invert())
        g.position.copy(tmp.a)
        g.scale.setScalar(draw / d)
      } else {
        g.position.copy(place.pos)
        g.scale.setScalar(SCALE)
      }
    }
    msTime.value = t
    fleet?.update(t, skyFrame.sun, gl.domElement.height)
    const spin = (t * Math.PI * 2) / 240
    if (ringRef.current) ringRef.current.rotation.x = spin
    lightMat.uniforms.uSpin.value = spin
    lightMat.uniforms.uPx.value = gl.getPixelRatio()
    // The core's belt and the engines breathe, slowly, out of step.
    mats.glow.color.setRGB(0.5, 1.3, 3.6).multiplyScalar(0.75 + 0.25 * Math.sin(t * 0.7) + 0.08 * Math.sin(t * 3.1))
    // Searchlights sweep down through the cloud.
    beams.current.forEach((b, i) => {
      if (!b) return
      b.rotation.z = 0.35 * Math.sin(t * 0.09 + i * 2.4) + (i ? 0.25 : -0.25)
      b.rotation.x = 0.3 * Math.sin(t * 0.06 + i * 1.3)
    })
    // The sun, for the cloud's lit edges (in the sky group's world: its quaternion is the sky's).
    ;(cloud.material as THREE.ShaderMaterial).uniforms.uSun.value.copy(skyFrame.sun)
    // Shuttles fly their runs: ease in and out, nose along the path, gone between runs.
    runs.forEach((r, i) => {
      const o = shuttles.current[i]
      if (!o) return
      const cyc = r.dur + 14
      const u = ((t - r.t0) % cyc) / r.dur
      if (u < 0 || u > 1) {
        o.scale.setScalar(1e-6)
        return
      }
      const e = u * u * (3 - 2 * u)
      tmp.a.lerpVectors(r.from, r.to, e)
      // A gentle arc, not a straight line.
      tmp.a.y += Math.sin(u * Math.PI) * 260
      o.position.copy(tmp.a)
      tmp.b.lerpVectors(r.from, r.to, Math.min(1, e + 0.01))
      tmp.b.y += Math.sin(Math.min(1, u + 0.01) * Math.PI) * 260
      tmp.b.sub(tmp.a)
      if (tmp.b.lengthSq() > 1e-6) o.quaternion.setFromUnitVectors(X, tmp.b.normalize())
      o.scale.setScalar(r.inbound ? Math.min(1, (1 - u) * 30) : Math.min(1, u * 30))
    })
  })

  return (
    <group ref={root} position={place.pos} quaternion={place.q} scale={SCALE}>
      {built.core.hull && <mesh geometry={built.core.hull} material={mats.hull} />}
      {built.core.glow && <mesh geometry={built.core.glow} material={mats.glow} />}
      {built.core.warm && <mesh geometry={built.core.warm} material={mats.warm} />}
      <group ref={ringRef}>
        {built.ring.ring && <mesh geometry={built.ring.ring} material={mats.ring} />}
        {built.ring.hull && <mesh geometry={built.ring.hull} material={mats.hull} />}
        {built.ring.glow && <mesh geometry={built.ring.glow} material={mats.glow} />}
        {built.ring.warm && <mesh geometry={built.ring.warm} material={mats.warm} />}
      </group>
      <points geometry={lights} material={lightMat} frustumCulled={false} renderOrder={906} />
      {[0, 1].map((i) => (
        <group key={i} ref={(o) => void (beams.current[i] = o)} position={[i ? 260 : -260, -CORE_R + 60, 0]}>
          <mesh geometry={beamGeo} material={beamMat} renderOrder={907} frustumCulled={false} />
        </group>
      ))}
      {runs.map((_, i) => (
        <group key={i} ref={(o) => void (shuttles.current[i] = o)} scale={1e-6}>
          {shuttleGeo.hull && <mesh geometry={shuttleGeo.hull} material={mats.hull} />}
          {shuttleGeo.glow && <mesh geometry={shuttleGeo.glow} material={mats.glow} />}
          {shuttleGeo.warm && <mesh geometry={shuttleGeo.warm} material={mats.warm} />}
        </group>
      ))}
      {fleet && <primitive object={fleet.hulls} />}
      {fleet && <primitive object={fleet.glows} />}
      <primitive object={glow} />
      <primitive object={cloud} />
    </group>
  )
}
