import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MOON_MYTHS, type MoonMyth } from '../../content/moonMyths'
import { useMaze } from '../../stores/maze'
import { bakeAt } from './build'
import { BAKE_SCALE } from './consts'
import { CAMP, CHAMBERS, GLOWS, MYTH_LAMP, MYTH_R, MYTH_SITES, U0, mythLocal, type MythSite } from './layout'
import { floorNoise } from './sdf'
import { asset } from '../../utils/asset'
import { PropField, type Placed } from '../props/PropField'
import { Later } from '../Later'

/**
 * The Moon's conspiracy theories, set up in the Deep's chambers (layout MYTH_SITES puts one in each, content/
 * moonMyths.ts says what each claims and what the record shows): a film stage with its lander mock-up and lights, a
 * seismometer and a hanging bell, an alien dome and pylons, a relay dish and a half-lit globe, a riveted hull in the
 * floor, glowing glass lattices, stone spires with long shadows, a half-buried wreck, floating lights watched by a
 * telescope, an army blast door and crates, a wireframe Moon over a projector. Each has a work lamp (its light on
 * the rock is baked: layout GLOWS) and a plaque; within PLAQUE_R its myth shows on screen (components/CaveCaption).
 *
 * The equipment is real things (props/PropField.tsx: crates, radios, work lamps, NASA's lander and suit); the rest is
 * built from plain shapes, merged per set into one lit mesh and one glowing one (the light baked into the
 * vertices like the rock's, the headlamps on top), drawn only within SHOW_R; built one a frame, nearest first.
 */
const SHOW_R = 85
const PLAQUE_R = 13

type V3 = [number, number, number]
interface Opt {
  p?: V3
  r?: V3
  s?: V3
  metal?: number
  rough?: number
}
interface Box {
  h: V3
  p: V3
  ry: number
}

/** Collects one set's pieces (in its own frame: x across, y up from the floor, z toward the chamber's middle). */
class Kit {
  solid: THREE.BufferGeometry[] = []
  glow: THREE.BufferGeometry[] = []
  boxes: Box[] = []
  props: Placed[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()
  private place(g: THREE.BufferGeometry, o: Opt) {
    this.e.set(...(o.r ?? [0, 0, 0]))
    this.q.setFromEuler(this.e)
    this.m.compose(new THREE.Vector3(...(o.p ?? [0, 0, 0])), this.q, new THREE.Vector3(...(o.s ?? [1, 1, 1])))
    g.applyMatrix4(this.m)
    if (g.index) g = g.toNonIndexed()
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    return g
  }
  /** A lit piece: colour (sRGB hex), metalness and roughness. */
  S(g: THREE.BufferGeometry, col: number, o: Opt = {}) {
    g = this.place(g, o)
    const n = g.attributes.position.count
    const c = new THREE.Color(col)
    const cols = new Float32Array(n * 3),
      mr = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      cols.set([c.r, c.g, c.b], i * 3)
      mr.set([o.metal ?? 0.1, o.rough ?? 0.8], i * 2)
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    g.setAttribute('mr', new THREE.BufferAttribute(mr, 2))
    this.solid.push(g)
  }
  /** A glowing piece: its HDR colour (linear). */
  G(g: THREE.BufferGeometry, hdr: V3, o: Opt = {}) {
    g = this.place(g, o)
    const n = g.attributes.position.count
    const cols = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) cols.set([hdr[0] / BAKE_SCALE, hdr[1] / BAKE_SCALE, hdr[2] / BAKE_SCALE], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3))
    this.glow.push(g)
  }
  /** A real thing (props/PropField.tsx), its foot at p, its front (+z) turned by yaw, s times its size. */
  P(prop: string, p: V3, yaw = 0, s = 1, lean?: [number, number]) {
    this.props.push({ prop, p, yaw, s, lean })
  }
  /** A work lamp on its stand, h m tall, shining toward yaw: its two bulbs lit. */
  lamp(x: number, z: number, h: number, yaw: number) {
    const s = h / 1.79
    this.P('floodlight', [x, 0, z], yaw, s)
    const c = Math.cos(yaw),
      n = Math.sin(yaw)
    for (const sx of [-0.235, 0.235]) {
      const u = sx * s,
        w = 0.1 * s
      this.G(new THREE.PlaneGeometry(0.17 * s, 0.11 * s), [4, 3.4, 2.6], { p: [x + u * c + w * n, 1.565 * s, z - u * n + w * c], r: [0, yaw, 0] })
    }
    this.C([0.3 * s, h / 2, 0.3 * s], [x, h / 2, z])
  }
  /** A solid box for the rover to hit: half-extents, centre, yaw. */
  C(h: V3, p: V3, ry = 0) {
    this.boxes.push({ h, p, ry })
  }
  /** A thin rod from a to b. */
  rod(a: V3, b: V3, r: number, col: number, o: Opt = {}, glow?: V3) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = d.length()
    const g = new THREE.CylinderGeometry(r, r, len, 6)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q)
    const p: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    if (glow) this.G(g, glow, { p, r: [e.x, e.y, e.z] })
    else this.S(g, col, { ...o, p, r: [e.x, e.y, e.z] })
  }
  /** A tripod, feet spread `w`, head at height h over (x, z). */
  tripod(x: number, z: number, h: number, w: number, col = 0x2a2c30) {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3
      this.rod([x + Math.cos(a) * w, 0, z + Math.sin(a) * w], [x, h, z], 0.03, col, { metal: 0.7, rough: 0.4 })
    }
  }
}

// ── colours ──
const STEEL = 0x8a8f96,
  DARK = 0x24262b,
  GOLD = 0xb88a2e,
  OLIVE = 0x4b5320,
  CONCRETE = 0x77736c,
  STONE = 0x3b3733,
  WHITE = 0xd8d8d4

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (rt: number, rb: number, h: number, seg = 16) => new THREE.CylinderGeometry(rt, rb, h, seg)
const ball = (r: number, seg = 14) => new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1))

/** A seeded random, the same sets for everyone. */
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

const SETS: Record<MoonMyth['set'], (k: Kit, rand: () => number) => void> = {
  // a film stage: a regolith floor, a starry backdrop, a lander mock-up, a flag, two studio lights, a camera
  stage(k, rand) {
    k.S(box(9, 0.25, 7), 0x8c8983, { p: [0, 0.12, -0.5], rough: 0.97 })
    k.C([4.5, 0.15, 3.5], [0, 0.12, -0.5])
    k.S(box(9.4, 5, 0.2), 0x0a0b0f, { p: [0, 2.6, -4.1] })
    for (const x of [-4.8, 4.8]) k.S(box(0.2, 5.3, 0.4), STEEL, { p: [x, 2.65, -4.1], metal: 0.8, rough: 0.4 })
    k.C([4.8, 2.6, 0.25], [0, 2.6, -4.1])
    for (let i = 0; i < 40; i++) k.G(ball(0.035, 4), [2, 2, 2.2], { p: [(rand() - 0.5) * 8.8, 0.6 + rand() * 4.6, -3.99] })
    // the lander, a full-size-looking model on the set, and its actor
    k.P('lander', [-1.5, 0.25, -1.2], 0.5, 0.62)
    k.P('suit', [0.5, 0.25, 0.6], 0.2)
    k.C([0.35, 1, 0.35], [0.5, 1.2, 0.6])
    k.P('crateClosed', [-5.6, 0, 1.2], 0.4)
    k.P('crateOpen', [5.6, 0, 1.0], -0.5)
    k.C([1.1, 1.6, 1.1], [-1.5, 1.8, -1.2])
    // the flag on its rod (rippled)
    k.S(cyl(0.025, 0.025, 2.6, 6), WHITE, { p: [1.6, 1.4, 0.2], metal: 0.8, rough: 0.3 })
    k.S(cyl(0.02, 0.02, 1.3, 6), WHITE, { p: [2.25, 2.6, 0.2], r: [0, 0, Math.PI / 2], metal: 0.8 })
    const flag = new THREE.PlaneGeometry(1.3, 0.85, 10, 4)
    const fp = flag.attributes.position
    for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin((fp.getX(i) + 0.65) * 7) * 0.05 * (fp.getX(i) + 0.65))
    flag.computeVertexNormals()
    k.S(flag.clone(), 0xc8c4bc, { p: [2.25, 2.18, 0.2], rough: 0.9 })
    k.S(flag, 0xc8c4bc, { p: [2.25, 2.18, 0.2], r: [0, Math.PI, 0], rough: 0.9 })
    // two studio lights on stands, aimed at the stage
    for (const sx of [-1, 1]) k.lamp(sx * 4.2, 3.4, 2.7, Math.atan2(-sx * 4.2, -4.6))
    // the film camera
    k.tripod(0, 4.6, 1.4, 0.55)
    k.S(box(0.5, 0.5, 0.85), DARK, { p: [0, 1.65, 4.6], metal: 0.4 })
    k.S(cyl(0.12, 0.15, 0.4), 0x111111, { p: [0, 1.67, 4.0], r: [Math.PI / 2, 0, 0], metal: 0.6, rough: 0.3 })
    k.S(cyl(0.3, 0.3, 0.1, 18), DARK, { p: [0, 2.1, 4.55], r: [0, 0, Math.PI / 2] })
    k.C([0.4, 1, 0.4], [0, 1, 4.6])
  },
  // a seismometer wired to its station, a seismograph still ringing, and a bronze bell under a frame
  bell(k) {
    k.S(box(1.3, 0.85, 1), 0x9a9a98, { p: [2.2, 0.43, 0.8], metal: 0.6, rough: 0.5 })
    k.C([0.65, 0.45, 0.5], [2.2, 0.43, 0.8])
    k.S(cyl(0.04, 0.04, 1.8, 6), STEEL, { p: [2.5, 1.75, 0.8], metal: 0.8 })
    k.S(new THREE.SphereGeometry(0.5, 16, 6, 0, Math.PI * 2, 0, 1.0), WHITE, { p: [2.5, 2.25, 0.8], r: [Math.PI, 0, 0], metal: 0.5, rough: 0.4 })
    k.S(cyl(0.42, 0.42, 0.5), GOLD, { p: [3.6, 0.25, -1.4], metal: 0.95, rough: 0.35 })
    k.S(cyl(0.95, 0.95, 0.03, 24), 0xbcbcbc, { p: [3.6, 0.02, -1.4], metal: 0.8, rough: 0.3 })
    k.rod([3.6, 0.06, -1.4], [2.2, 0.06, 0.8], 0.025, 0x111111)
    k.P('instrument', [1.85, 0.85, 0.9], 0.2, 1.6)
    k.P('toolbox', [1.2, 0, 1.6], -0.5, 1.2)
    k.P('radio', [3.4, 0, 1.3], -0.4, 1.4)
    // the seismograph: a standing panel, its trace a long slow fading ring
    k.S(box(2.4, 1.3, 0.12), DARK, { p: [-0.2, 1.45, 2.4], r: [-0.15, 0, 0], metal: 0.5 })
    for (const x of [-1.2, 0.8]) k.S(box(0.1, 0.9, 0.1), DARK, { p: [x, 0.45, 2.45] })
    k.C([1.2, 1, 0.15], [-0.2, 1, 2.42])
    for (let i = 0; i < 60; i++) {
      const t = i / 59
      const y = Math.sin(t * 46) * Math.exp(-t * 2.2) * 0.42 * Math.min(1, t * 12)
      k.G(box(0.034, 0.05 + Math.abs(y) * 0.1, 0.02), [0.4, 2.4, 1.4], { p: [-1.25 + t * 2.1, 1.47 + y, 2.48 + 0.07], r: [-0.15, 0, 0] })
    }
    // the bell, hung from a timber frame
    const prof = [
      [0.02, 2.0],
      [0.55, 1.95],
      [0.72, 1.7],
      [0.8, 1.2],
      [0.95, 0.6],
      [1.2, 0.15],
      [1.25, 0.05],
      [1.1, 0.0],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    k.S(new THREE.LatheGeometry(prof, 28), 0x7a5a2c, { p: [-2.4, 1.1, -1.8], metal: 0.95, rough: 0.38 })
    k.S(ball(0.22, 10), 0x4a3a20, { p: [-2.4, 1.25, -1.8], metal: 0.9 })
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) k.rod([-2.4 + sx * 1.9, 0, -1.8 + sz * 0.9], [-2.4 + sx * 1.6, 3.5, -1.8], 0.12, 0x4a3826, { rough: 0.9 })
    k.S(box(3.6, 0.26, 0.3), 0x4a3826, { p: [-2.4, 3.55, -1.8], rough: 0.9 })
    k.S(cyl(0.05, 0.05, 0.45, 6), 0x222222, { p: [-2.4, 3.2, -1.8], metal: 0.9 })
    k.C([2, 1.8, 1], [-2.4, 1.8, -1.8])
  },
  // an alien dome, ribbed, three pylons with glowing seams, a landing ring
  farbase(k) {
    k.S(new THREE.SphereGeometry(2.8, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0x2b2e35, { p: [-0.6, 0, -1.2], metal: 0.7, rough: 0.35 })
    for (let i = 0; i < 6; i++) k.S(new THREE.TorusGeometry(2.86, 0.09, 6, 24, Math.PI), 0x1a1c21, { p: [-0.6, 0, -1.2], r: [0, (i / 6) * Math.PI, 0], metal: 0.8 })
    k.G(new THREE.TorusGeometry(2.85, 0.05, 6, 48), [1.4, 0.5, 2.4], { p: [-0.6, 0.35, -1.2], r: [Math.PI / 2, 0, 0] })
    k.G(box(1.1, 1.6, 0.05), [0.5, 0.18, 0.9], { p: [-0.6, 0.8, 1.55] })
    k.C([2.2, 1.6, 2.2], [-0.6, 1.4, -1.2])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5,
        x = Math.cos(a) * 4.3 - 0.4,
        z = Math.sin(a) * 3.6 - 0.6
      k.S(cyl(0.12, 0.55, 5.2, 5), 0x1f2126, { p: [x, 2.6, z], metal: 0.8, rough: 0.3 })
      for (let j = 0; j < 4; j++) k.G(box(0.05, 0.7, 0.05), [1.6, 0.6, 2.6], { p: [x + 0.4 - j * 0.02, 1.0 + j * 1.0, z], r: [0, 0, 0.09] })
      k.C([0.45, 2.6, 0.45], [x, 2.6, z])
    }
    k.G(new THREE.TorusGeometry(1.6, 0.04, 6, 40), [0.4, 1.4, 1.8], { p: [3.2, 0.04, 2.4], r: [Math.PI / 2, 0, 0] })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      k.G(box(0.25, 0.04, 0.25), [0.5, 1.8, 2.2], { p: [3.2 + Math.cos(a) * 1.6, 0.04, 2.4 + Math.sin(a) * 1.6] })
    }
  },
  // a relay dish on its mast, solar arrays, and a globe half in sunlight: the far side's day
  darkside(k) {
    k.P('dish', [0, 0, -2.2], 0.3, 0.17)
    k.C([1.3, 2.4, 1.3], [0, 2.4, -2.2])
    k.P('utility', [1.9, 0, -1.4], -0.4, 1.2)
    for (const sx of [-1, 1]) {
      const x = sx * 3.2
      k.S(box(3, 0.06, 1.7), 0x14213d, { p: [x, 1.3, 0.6], r: [-0.6, 0, 0], metal: 0.6, rough: 0.25 })
      for (let i = 1; i < 5; i++) k.S(box(0.02, 0.07, 1.7), 0x9aa0a8, { p: [x - 1.5 + i * 0.6, 1.31, 0.6], r: [-0.6, 0, 0], metal: 0.9 })
      for (const dx of [-1.2, 1.2]) k.rod([x + dx, 0, 0.6], [x + dx, 1.2, 0.6], 0.04, STEEL, { metal: 0.8 })
      k.C([1.5, 0.7, 0.7], [x, 0.7, 0.6])
    }
    // the globe: lit half to the lamp, dark half away (the far side in its day)
    k.S(cyl(0.06, 0.25, 1.2), DARK, { p: [0, 0.6, 3], metal: 0.6 })
    k.G(new THREE.SphereGeometry(0.7, 24, 12, 0, Math.PI), [1.4, 1.35, 1.25], { p: [0, 1.9, 3], r: [0, -Math.PI / 2, 0] })
    k.S(new THREE.SphereGeometry(0.7, 24, 12, 0, Math.PI), 0x15161a, { p: [0, 1.9, 3], r: [0, Math.PI / 2, 0] })
    k.S(new THREE.TorusGeometry(0.85, 0.025, 6, 40), GOLD, { p: [0, 1.9, 3], r: [0, Math.PI / 2, 0.4], metal: 0.9, rough: 0.3 })
    k.C([0.3, 0.9, 0.3], [0, 0.9, 3])
  },
  // a riveted metal hull breaking up through the floor, ribbed, a hatch in it
  hull(k, rand) {
    const R = 6
    const yc = -R + 2.1
    const arc = (a: number, rr: number): [number, number] => [yc + Math.cos(a) * rr, -1 + Math.sin(a) * rr]
    // (an open cylinder's arc faces +z: turned about z its axis lies along x, then about x the arc faces up)
    k.S(new THREE.CylinderGeometry(R, R, 7, 40, 1, true, -0.62, 1.24), 0x5d6168, { p: [0, yc, -1], r: [-Math.PI / 2, 0, Math.PI / 2], metal: 0.85, rough: 0.5 })
    for (const x of [-3.5, -1.2, 1.2, 3.5]) {
      for (let i = 0; i < 10; i++) {
        const a0 = -0.6 + (i / 10) * 1.2,
          a1 = -0.6 + ((i + 1) / 10) * 1.2
        const [y0, z0] = arc(a0, R + 0.1),
          [y1, z1] = arc(a1, R + 0.1)
        k.rod([x, y0, z0], [x, y1, z1], 0.13, 0x3e4146, { metal: 0.85, rough: 0.45 })
      }
      for (let i = 0; i < 9; i++) {
        const [y, z] = arc(-0.56 + (i / 8) * 1.12, R + 0.2)
        k.S(ball(0.06, 5), 0x8a8e94, { p: [x + 0.18, y, z], metal: 0.9, rough: 0.4 })
      }
    }
    k.S(new THREE.TorusGeometry(0.75, 0.12, 8, 24), 0x2e3034, { p: [0.2, 2.12, -1.2], r: [Math.PI / 2, 0, 0], metal: 0.85 })
    k.S(cyl(0.7, 0.7, 0.06, 24), 0x26282c, { p: [0.2, 2.1, -1.2], metal: 0.8 })
    k.G(new THREE.TorusGeometry(0.9, 0.025, 6, 32), [2.2, 1.0, 0.3], { p: [0.2, 2.12, -1.2], r: [Math.PI / 2, 0, 0] })
    k.C([3.6, 1.0, 2.6], [0, 1.0, -1])
    k.P('ladder', [2.2, 0, 2.5], Math.PI, 1.15, [0.42, 0])
    k.P('pick', [1.2, 0.05, 2.6], 0.5, 1, [-1.45, 0])
    k.P('toolbox', [3.1, 0, 3.0], -0.3, 1.2)
    k.P('torch', [0.4, 0, 3.2], Math.PI, 1.5)
    // broken rock heaped at its edges
    for (let i = 0; i < 12; i++) {
      const sx = rand() < 0.5 ? -1 : 1
      k.S(new THREE.DodecahedronGeometry(0.3 + rand() * 0.5), STONE, {
        p: [(rand() - 0.5) * 7, 0.15, -1 + sx * (3.2 + rand() * 0.8)],
        r: [rand() * 3, rand() * 3, 0],
        rough: 0.95,
      })
    }
  },
  // lattices of glowing glass: two towers and a broken dome, shards about
  glass(k, rand) {
    const GL: V3 = [0.35, 0.9, 1.1]
    for (const [x, z, h] of [
      [-2.6, -1.6, 7.5],
      [0.6, -2.6, 5.5],
    ] as const) {
      const w = 0.65
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        k.rod([x + sx * w, 0, z + sz * w], [x + sx * w * 0.6, h, z + sz * w * 0.6], 0.04, 0, {}, GL)
      for (let y = 1; y < h; y += 1.1) {
        const f = 1 - (y / h) * 0.4
        k.G(new THREE.TorusGeometry(w * f * 1.41, 0.02, 4, 4), GL, { p: [x, y, z], r: [Math.PI / 2, 0, Math.PI / 4] })
      }
      k.C([0.7, h / 2, 0.7], [x, h / 2, z])
    }
    // the dome: an icosphere's edges, its top half
    const ico = new THREE.IcosahedronGeometry(2.3, 1)
    const p = ico.attributes.position
    const seen = new Set<string>()
    const key = (v: THREE.Vector3) => v.toArray().map((n) => n.toFixed(2)).join(',')
    for (let i = 0; i < p.count; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = new THREE.Vector3().fromBufferAttribute(p, i + j),
          b = new THREE.Vector3().fromBufferAttribute(p, i + ((j + 1) % 3))
        if (a.y < -0.05 || b.y < -0.05) continue
        const id = [key(a), key(b)].sort().join('|')
        if (seen.has(id) || rand() < 0.12) continue // (some struts gone)
        seen.add(id)
        k.rod([a.x + 2.6, a.y, a.z + 0.8], [b.x + 2.6, b.y, b.z + 0.8], 0.03, 0, {}, [0.25, 0.7, 0.9])
      }
    ico.dispose()
    k.P('crateClosed', [-0.6, 0, 2.7], 0.3)
    k.P('laptop', [-0.6, 0.3, 2.7], 0.3)
    k.P('camera', [-0.1, 0, 3.1], 2.8)
    k.C([2, 1.2, 2], [2.6, 1.2, 0.8])
    for (let i = 0; i < 9; i++)
      k.G(new THREE.ConeGeometry(0.08 + rand() * 0.08, 0.4 + rand() * 0.7, 5), [0.2, 0.55, 0.7], {
        p: [(rand() - 0.5) * 8, 0.2, 2 + rand() * 2],
        r: [(rand() - 0.5) * 1.6, 0, (rand() - 0.5) * 1.6],
      })
  },
  // stone spires in a pattern, a low lamp drawing their shadows long across the floor
  spires(k, rand) {
    const pts: V3[] = [
      [-3, 0, -2.5],
      [-0.5, 0, -3.2],
      [2.4, 0, -2.2],
      [-1.8, 0, 0.2],
      [1.2, 0, -0.4],
      [3.4, 0, 0.8],
    ]
    for (const [x, , z] of pts) {
      const h = 3 + rand() * 4.5,
        r = 0.45 + rand() * 0.4
      k.S(new THREE.CylinderGeometry(0.05, r, h, 5), STONE, { p: [x, h / 2 - 0.1, z], r: [(rand() - 0.5) * 0.12, rand() * 3, (rand() - 0.5) * 0.12], rough: 0.95 })
      // its shadow: long, away from the low lamp at the left
      const len = h * 2.4
      k.S(new THREE.PlaneGeometry(r * 1.4, len), 0x030303, { p: [x + len / 2, 0.03, z + 0.1], r: [-Math.PI / 2, 0, -Math.PI / 2], rough: 1 })
      k.C([r * 0.8, h / 2, r * 0.8], [x, h / 2, z])
    }
    // the low lamp
    k.P('torch', [-5, 0, -0.8], Math.PI / 2, 3)
    k.G(new THREE.CircleGeometry(0.15, 14), [4, 3.4, 2.5], { p: [-4.66, 0.2, -0.8], r: [0, Math.PI / 2, 0] })
    k.P('crateOpen', [-5.3, 0, 0.9], 0.9)
  },
  // a long ship, nose down in the floor, its ribs open at the tail, a few windows still lit
  wreck(k, rand) {
    const tilt = 0.2
    const prof: THREE.Vector2[] = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14
      prof.push(new THREE.Vector2(1.35 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.55) + 0.001, t * 10 - 5))
    }
    const r: V3 = [0, 0.5, Math.PI / 2 + tilt]
    k.S(new THREE.LatheGeometry(prof, 20, 0, Math.PI * 1.75), 0x4a4d52, { p: [0, 0.6, -1.4], r, metal: 0.8, rough: 0.5 })
    const ax = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...r))
    for (let i = 0; i < 8; i++) {
      const d = -1.5 + i * 0.75
      k.G(box(0.2, 0.12, 0.08), [2.2, 1.3, 0.5], {
        p: [ax.x * d + Math.sin(0.5) * 1.25, 0.6 + ax.y * d + 0.6, -1.4 + ax.z * d + Math.cos(0.5) * 1.25],
        r: [0, 0.5, tilt],
      })
    }
    for (let i = 0; i < 4; i++) {
      const d = 3 + i * 0.45
      k.S(new THREE.TorusGeometry(1.15 - i * 0.15, 0.08, 6, 18, Math.PI * 1.2), 0x2c2e32, {
        p: [ax.x * d, 0.6 + ax.y * d, -1.4 + ax.z * d],
        r: [0, 0.5 + Math.PI / 2, tilt],
        metal: 0.8,
      })
    }
    k.C([4.6, 1.1, 1.2], [0, 0.9, -1.4], 0.5)
    k.P('toolchest', [2.6, 0, 2.4], -0.4)
    k.P('barrel', [3.8, 0, 1.6], 0.8)
    k.P('barrel', [4.2, 0, 2.3], 2)
    k.P('pick', [1.6, 0.05, 2.9], 1.1, 1, [-1.45, 0])
    k.P('torch', [1.9, 0, 2.2], 3.6, 1.5)
    k.S(new THREE.TorusGeometry(2, 0.6, 6, 20), STONE, { p: [-ax.x * 4.6, 0.05, -1.4 - ax.z * 4.6], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.35], rough: 0.95 })
    for (let i = 0; i < 10; i++)
      k.S(box(0.2 + rand() * 0.6, 0.05, 0.2 + rand() * 0.8), 0x3a3d42, {
        p: [(rand() - 0.5) * 9, 0.05, 1 + rand() * 2.5],
        r: [rand() * 0.5, rand() * 3, rand() * 0.5],
        metal: 0.8,
      })
  },
  // lights hanging in the air, a telescope on them, a logger, a fresh little crater with its flash
  lights(k, rand) {
    for (let i = 0; i < 6; i++)
      k.G(ball(0.18 + rand() * 0.25, 12), [2.4, 2.2, 1.7], { p: [-1.6 + (rand() - 0.5) * 3.5, 2.6 + rand() * 2.6, -1.8 + (rand() - 0.5) * 2.5] })
    k.tripod(2.6, 2.6, 1.5, 0.6)
    const yaw = Math.atan2(-1.6 - 2.6, -1.8 - 2.6)
    k.S(cyl(0.16, 0.16, 1.5), WHITE, { p: [2.6, 1.9, 2.6], r: [Math.PI / 2 - 0.45, yaw, 0], metal: 0.4, rough: 0.4 })
    k.C([0.4, 1, 0.4], [2.6, 1, 2.6])
    k.P('crateClosed', [3.9, 0, 1.2], -0.5, 1.2)
    k.P('radio', [3.85, 0.36, 1.2], -0.5, 1.3)
    k.P('laptop', [1.6, 0, 3.2], 0.6)
    k.P('instrument', [3.3, 0, 2.0], -0.6, 1.4)
    k.S(new THREE.TorusGeometry(0.9, 0.3, 6, 20), STONE, { p: [-3.2, 0.02, 2.4], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.35], rough: 0.95 })
    k.G(ball(0.12, 8), [4, 3, 2], { p: [-3.2, 0.05, 2.4] })
  },
  // an army's blast door in a concrete frame, crates, a radio mast, sandbags
  horizon(k, rand) {
    for (const x of [-2.3, 2.3]) k.S(box(0.9, 4.2, 0.9), CONCRETE, { p: [x, 2.1, -3], rough: 0.95 })
    k.S(box(5.5, 0.9, 0.9), CONCRETE, { p: [0, 4.4, -3], rough: 0.95 })
    k.S(box(3.7, 3.6, 0.35), OLIVE, { p: [0, 1.8, -2.9], metal: 0.6, rough: 0.55 })
    k.S(new THREE.TorusGeometry(0.45, 0.05, 6, 20), 0x9a9a90, { p: [0, 1.8, -2.68], metal: 0.9, rough: 0.35 })
    for (let i = 0; i < 3; i++) k.S(box(0.9, 0.04, 0.04), 0x9a9a90, { p: [0, 1.8, -2.66], r: [0, 0, (i / 3) * Math.PI], metal: 0.9 })
    k.G(ball(0.12, 8), [3, 0.25, 0.1], { p: [0, 4.0, -2.5] })
    k.C([2.75, 2.2, 0.5], [0, 2.2, -3])
    for (const [x, y, z, a] of [
      [-3.6, 0, -0.6, 0.05],
      [-3.6, 1, -0.6, -0.08],
      [-3.6, 2, -0.6, 0.12],
      [-3.55, 0, 0.35, -0.06],
      [-3.6, 1, 0.35, 0.1],
      [-2.4, 0, -0.2, 0.2],
    ])
      k.P('crateClosed', [x, y * 0.39, z], a + (rand() - 0.5) * 0.1, 1.3)
    k.P('radio', [-2.4, 0.39, -0.2], 0.3, 1.2)
    k.P('crateOpen', [-2.3, 0, 1.0], 0.3, 1.2)
    k.P('ammo', [-1.5, 0, 0.6], 0.5, 1.5)
    k.P('ammo', [-1.35, 0, 0.95], 0.9, 1.5)
    k.P('barrel', [2.9, 0, -2.2], 0.3)
    k.P('barrel', [2.5, 0, -1.5], 1.9)
    k.P('camera', [1.9, 3.55, -2.45], 0.5, 1.4)
    k.C([1.2, 1.2, 1], [-3.1, 1.2, 0])
    k.S(cyl(0.06, 0.08, 6), STEEL, { p: [3.6, 3, -1.5], metal: 0.8 })
    for (let y = 2; y < 6; y += 1.2) k.S(box(1, 0.04, 0.04), STEEL, { p: [3.6, y, -1.5], metal: 0.8 })
    k.G(ball(0.08, 6), [3, 0.2, 0.1], { p: [3.6, 6.05, -1.5] })
    k.C([0.2, 3, 0.2], [3.6, 3, -1.5])
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 6 - row; i++)
        k.S(new THREE.CapsuleGeometry(0.2, 0.45, 3, 8), 0x857a58, { p: [0.6 + i * 0.52 + row * 0.26, 0.2 + row * 0.36, 1.6], r: [0, 0, Math.PI / 2], s: [1, 1, 0.8], rough: 0.95 })
    k.C([1.6, 0.4, 0.3], [1.9, 0.4, 1.6])
  },
  // a projector throwing a wireframe Moon into the air
  hologram(k) {
    k.S(box(1.4, 0.8, 1.4), DARK, { p: [0, 0.4, -0.8], metal: 0.6, rough: 0.4 })
    k.S(cyl(0.4, 0.5, 0.3), 0x111111, { p: [0, 0.95, -0.8], metal: 0.7, rough: 0.3 })
    k.G(new THREE.CircleGeometry(0.32, 16), [0.6, 2.4, 3], { p: [0, 1.11, -0.8], r: [-Math.PI / 2, 0, 0] })
    k.C([0.7, 0.5, 0.7], [0, 0.5, -0.8])
    const C: V3 = [0.25, 1.0, 1.3]
    for (let i = 0; i < 6; i++) k.G(new THREE.TorusGeometry(2.1, 0.018, 4, 48), C, { p: [0, 3.6, -0.8], r: [0, (i / 6) * Math.PI, 0] })
    for (const t of [-0.75, -0.4, 0, 0.4, 0.75]) {
      const rr = 2.1 * Math.cos(Math.asin(t))
      k.G(new THREE.TorusGeometry(rr, 0.018, 4, 48), C, { p: [0, 3.6 + t * 2.1, -0.8], r: [Math.PI / 2, 0, 0] })
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2
      k.rod([Math.cos(a) * 0.35, 1.1, -0.8 + Math.sin(a) * 0.35], [Math.cos(a) * 1.7, 2.3, -0.8 + Math.sin(a) * 1.7], 0.012, 0, {}, [0.12, 0.5, 0.65])
    }
    for (let i = 0; i < 3; i++) k.rod([0.7, 0.05, -0.8 + i * 0.2], [3, 0.05, 1 + i * 0.3], 0.04, 0x111111)
    k.P('utility', [3.2, 0, 1.4], -0.6, 1.2)
    k.P('crateClosed', [2.2, 0, 2.2], -0.4)
    k.P('laptop', [2.2, 0.3, 2.2], -0.4)
  },
}

/** The framed photo (content/moonMyths.ts `photo`): where it stands in a set's frame, and the picture's height. */
const FRAME = { x: -4.6, y: 1.95, z: 4.0, h: 2.2 }
const frameW = (m: MoonMyth) => FRAME.h * (m.photo?.aspect ?? 1)
/** The frame for a set's photo: a dark steel frame on two legs, a backing board, a small lamp over it. */
function frame(k: Kit, m: MoonMyth) {
  const W = frameW(m),
    H = FRAME.h,
    { x, y, z } = FRAME,
    t = 0.12
  k.S(box(W + 0.24, H + 0.24, 0.05), 0x17181b, { p: [x, y, z - 0.06], metal: 0.3 })
  for (const sy of [-1, 1]) k.S(box(W + 2 * t, t, t), DARK, { p: [x, y + sy * (H / 2 + t / 2), z], metal: 0.7, rough: 0.35 })
  for (const sx of [-1, 1]) k.S(box(t, H, t), DARK, { p: [x + sx * (W / 2 + t / 2), y, z], metal: 0.7, rough: 0.35 })
  for (const sx of [-1, 1]) k.rod([x + sx * (W / 2 - 0.2), 0, z - 0.25], [x + sx * (W / 2 - 0.2), y - H / 2, z - 0.05], 0.05, DARK, { metal: 0.7 })
  k.S(box(0.9, 0.08, 0.22), DARK, { p: [x, y + H / 2 + 0.32, z + 0.16], r: [0.5, 0, 0], metal: 0.6 })
  k.G(box(0.8, 0.02, 0.16), [3.2, 2.9, 2.4], { p: [x, y + H / 2 + 0.28, z + 0.18], r: [0.5, 0, 0] })
  k.C([W / 2 + 0.2, (y + H / 2) / 2, 0.25], [x, (y + H / 2) / 2, z - 0.1])
}

/** The plaque at a set's front, and the work lamp over it. */
function common(k: Kit) {
  k.S(box(0.12, 1.1, 0.12), DARK, { p: [4.4, 0.55, 3.8], metal: 0.6 })
  k.S(box(0.95, 0.06, 0.65), 0x34373d, { p: [4.4, 1.14, 3.8], r: [0.5, -0.6, 0], metal: 0.6, rough: 0.4 })
  k.G(box(0.8, 0.01, 0.5), [0.35, 0.9, 1.1], { p: [4.4, 1.18, 3.8], r: [0.5, -0.6, 0] })
  k.C([0.35, 0.6, 0.35], [4.4, 0.6, 3.8])
  const [lx, ly, lz] = MYTH_LAMP
  k.lamp(lx, lz, ly, Math.atan2(-lx, -lz))
}

function propMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bake;\nattribute vec2 mr;\nvarying vec3 vBake;\nvarying vec2 vMR;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = bake;\nvMR = mr;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBake;\nvarying vec2 vMR;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vMR.y;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vMR.x;')
      // (the baked light, as on the rock; a metal takes it a little less flat, more of it from its sheen)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vBake * (4.0 - 2.2 * vMR.x);')
  }
  m.customProgramCacheKey = () => 'cave-prop-1'
  return m
}

interface Built {
  site: MythSite
  floor: number
  solid: THREE.BufferGeometry
  glow: THREE.BufferGeometry
  boxes: Box[]
  props: Placed[]
}

/** A set's real things, moved from its own frame into the cave's, each on the floor under it. */
function placeProps(site: { x: number; z: number; yaw: number; chamber: number }, props: Placed[]): Placed[] {
  return props.map((i) => {
    const [x, z] = mythLocal(site, i.p[0], i.p[2])
    return { ...i, p: [x, CHAMBERS[site.chamber].floor + floorNoise(x, z) + i.p[1], z], yaw: (i.yaw ?? 0) + site.yaw }
  })
}

/** The first expedition's camp beside the lift's pad (layout CAMP): what they left when they went on in. */
function camp(k: Kit) {
  k.P('crateClosed', [-2.6, 0, -0.4], 0.5, 1.3)
  k.P('crateClosed', [-2.5, 0.39, -0.45], 0.3, 1.3)
  k.P('crateOpen', [-2.9, 0, 1.0], 0.9, 1.3)
  k.P('crateClosed', [0.2, 0, -0.6], -0.1, 1.3)
  k.P('radio', [0.05, 0.39, -0.6], -0.1, 1.2)
  k.P('laptop', [1.2, 0, -0.1], -0.4)
  k.P('barrel', [2.6, 0, -0.9], 0.4)
  k.P('barrel', [3.2, 0, -0.4], 2.1)
  k.P('toolchest', [2.3, 0, 0.6], -0.8)
  k.P('instrument', [-1.2, 0, 0.3], 0.3, 1.4)
  k.P('pick', [-1.75, 0.02, 0.9], 0.2, 1, [-1.5, 0])
  k.P('torch', [-0.6, 0, 0.8], 0.6, 1.5)
  k.P('suit', [-1.5, 0, -1.2], 0.35)
  k.C([1.1, 0.6, 0.9], [-2.6, 0.6, 0.2])
  k.C([0.6, 0.6, 0.4], [0.2, 0.5, -0.6])
  k.C([0.9, 0.6, 0.8], [2.7, 0.6, -0.2])
  k.C([0.35, 1, 0.35], [-1.5, 1, -1.2])
  k.lamp(1.6, -1.6, 2.6, 0)
}

export function buildSet(site: MythSite): Built {
  const myth = MOON_MYTHS[site.myth]
  const k = new Kit()
  SETS[myth.set](k, rng(site.chamber * 7919 + 17))
  common(k)
  if (myth.photo) frame(k, myth)
  const c = CHAMBERS[site.chamber]
  const floor = c.floor + floorNoise(site.x, site.z)
  const solid = mergeGeometries(k.solid)!
  const glow = mergeGeometries(k.glow)!
  k.solid.forEach((g) => g.dispose())
  k.glow.forEach((g) => g.dispose())
  // into the cave's frame: turned, set down (each piece on the floor under it), the light baked in
  const m = new THREE.Matrix4().makeRotationY(site.yaw).setPosition(site.x, floor, site.z)
  for (const g of [solid, glow]) {
    g.applyMatrix4(m)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + c.floor + floorNoise(p.getX(i), p.getZ(i)) - floor)
  }
  const lights = GLOWS.filter((L) => Math.hypot(L.p[0] - site.x, L.p[2] - site.z) < L.range + MYTH_R + 4)
  const p = solid.attributes.position,
    n = solid.attributes.normal
  const bake = new Float32Array(p.count * 3)
  const o = [0, 0, 0]
  for (let i = 0; i < p.count; i++) {
    bakeAt(lights, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), 1, o)
    bake.set(o, i * 3)
  }
  solid.setAttribute('bake', new THREE.BufferAttribute(bake, 3))
  solid.computeBoundingSphere()
  glow.computeBoundingSphere()
  return { site, floor, solid, glow, boxes: k.boxes, props: placeProps(site, k.props) }
}

export function MythSets() {
  const camera = useThree((s) => s.camera)
  const mats = useMemo(
    () => ({
      solid: propMaterial(),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(BAKE_SCALE, BAKE_SCALE, BAKE_SCALE) }),
    }),
    [],
  )
  // built a set a frame, the nearest first (all at once is ~0.2 s: a hitch on the way down)
  const [sets, setSets] = useState<Built[]>([])
  const base = useMemo(() => {
    const k = new Kit()
    camp(k)
    const floor = CHAMBERS[CAMP.chamber].floor + floorNoise(CAMP.x, CAMP.z)
    const glow = mergeGeometries(k.glow)!.applyMatrix4(new THREE.Matrix4().makeRotationY(CAMP.yaw).setPosition(CAMP.x, floor, CAMP.z))
    return { glow, boxes: k.boxes, props: placeProps(CAMP, k.props), site: CAMP, floor }
  }, [])
  // every set's equipment, once they're all built (one field: each kind of thing is drawn in one go)
  const items = useMemo(() => (sets.length === MYTH_SITES.length ? [...base.props, ...sets.flatMap((s) => s.props)] : null), [sets, base])
  const made = useRef<Built[]>([])
  const todo = useRef<MythSite[]>([...MYTH_SITES])
  useEffect(
    () => () => {
      made.current.forEach((s) => {
        s.solid.dispose()
        s.glow.dispose()
      })
      base.glow.dispose()
      mats.solid.dispose()
      mats.glow.dispose()
      if (useMaze.getState().lore !== null) useMaze.setState({ lore: null })
    },
    [mats, base],
  )
  // the photos: a picture each, its texture loaded when its set is built
  const pics = useMemo(() => {
    const loader = new THREE.TextureLoader()
    const cache = new Map<number, THREE.MeshBasicMaterial>()
    const geo = new THREE.PlaneGeometry(1, 1)
    return {
      geo,
      cache,
      mat(myth: number) {
        let m = cache.get(myth)
        if (!m) {
          const tex = loader.load(asset(`textures/myths/${MOON_MYTHS[myth].photo!.file}.jpg`))
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 4
          m = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.78, 0.78, 0.78) })
          cache.set(myth, m)
        }
        return m
      },
    }
  }, [])
  useEffect(
    () => () => {
      pics.geo.dispose()
      pics.cache.forEach((m) => {
        m.map?.dispose()
        m.dispose()
      })
    },
    [pics],
  )
  const groups = useRef<(THREE.Group | null)[]>([])
  const cam = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    cam.copy(camera.position).sub(U0v)
    if (todo.current.length) {
      let k = 0
      todo.current.forEach((s, i) => {
        const t = todo.current[k]
        if (Math.hypot(cam.x - s.x, cam.z - s.z) < Math.hypot(cam.x - t.x, cam.z - t.z)) k = i
      })
      made.current.push(buildSet(todo.current.splice(k, 1)[0]))
      setSets([...made.current])
    }
    let lore: number | null = null
    made.current.forEach((s, i) => {
      const d = Math.hypot(cam.x - s.site.x, cam.z - s.site.z)
      const g = groups.current[i]
      if (g) g.visible = d < SHOW_R && Math.abs(cam.y - s.floor) < 40
      if (d < PLAQUE_R && Math.abs(cam.y - s.floor) < 10) lore = s.site.myth
    })
    if (useMaze.getState().lore !== lore) useMaze.setState({ lore })
  })
  return (
    <>
      <mesh geometry={base.glow} material={mats.glow} />
      <Boxes boxes={base.boxes} site={base.site} floor={base.floor} />
      {items && (
        <Later delay={0}>
          <PropField items={items} lights={GLOWS} show={SHOW_R} />
        </Later>
      )}
      {sets.map((s, i) => (
        <group key={s.site.chamber} ref={(g) => void (groups.current[i] = g)}>
          <mesh geometry={s.solid} material={mats.solid} />
          <mesh geometry={s.glow} material={mats.glow} />
          {MOON_MYTHS[s.site.myth].photo &&
            (() => {
              const c = Math.cos(s.site.yaw),
                n = Math.sin(s.site.yaw)
              const px = FRAME.x,
                pz = FRAME.z + 0.002
              const m = MOON_MYTHS[s.site.myth]
              return (
                <mesh
                  geometry={pics.geo}
                  material={pics.mat(s.site.myth)}
                  position={[s.site.x + px * c + pz * n, s.floor + FRAME.y, s.site.z - px * n + pz * c]}
                  rotation={[0, s.site.yaw, 0]}
                  scale={[frameW(m), FRAME.h, 1]}
                />
              )
            })()}
          <Boxes boxes={s.boxes} site={s.site} floor={s.floor} />
        </group>
      ))}
    </>
  )
}
/** A set's solid boxes, in the cave's frame. */
function Boxes({ boxes, site, floor }: { boxes: Box[]; site: { x: number; z: number; yaw: number }; floor: number }) {
  return (
    <RigidBody type="fixed" colliders={false}>
      {boxes.map((b, j) => {
        const [x, z] = mythLocal(site, b.p[0], b.p[2])
        return <CuboidCollider key={j} args={b.h} position={[x, floor + b.p[1], z]} rotation={[0, site.yaw + b.ry, 0]} />
      })}
    </RigidBody>
  )
}
const U0v = new THREE.Vector3(...U0)
