import { useEffect, useMemo } from 'react'
import { ANISO } from '../../app/gpu'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ConvexHullCollider, RigidBody } from '@react-three/rapier'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATIONS } from '../../content/stations'
import { groundPoint } from '../world/planet'
import { skyFrame } from '../world/skyFrame'
import { STATION_FRAME, STATION_POS, stationLocal } from './stationPlace'
import { baseNet } from './baseNet'
import { registerSiteSound, type SiteSoundKind } from '../../systems/audio/worldAudio'

/**
 * The base: each station's site is one working part of a lunar outpost (docs/LUNAR-BASE.md) — a power
 * station (fission reactor and a vertical solar tower), a comms hub (Earth dish, LTE tower, laser
 * terminal), the crew habitat, an ice-prospecting drill, an ISRU oxygen plant with its excavator and
 * 3D-printer, a science station and a radio observatory. Powered by cables from the power station and
 * networked to the comms hub (baseNet.ts, BaseNetwork.tsx); every machine moves as it would, and sounds
 * close up (systems/audio/worldAudio.ts).
 *
 * Built from primitives with the finishes of flight hardware — white thermal paint with panel seams and
 * rivets, crinkled gold and silver multi-layer insulation, solar cells, radiators, anodised and bare
 * aluminium, regolith sandbags — every part on the ground under it, weathered by settled dust.
 */

// ── Finishes ───────────────────────────────────────────────────────────────────────────────────────────
/**
 * A hardware finish, weathered: regolith dust settled up from the ground (heaviest at the foot, gone by
 * ~2 m) and on every upward face; faint grime streaks down the sides; panel seams every half metre.
 */
function std(color: string, roughness: number, metalness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}, seams = true) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vSiteP;\nvarying vec3 vSiteN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvSiteP = position;\nvSiteN = normal;`)
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSiteP; varying vec3 vSiteN;
float sHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float sNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  vec3 n = normalize(vSiteN);
  float blot = sNoise(vSiteP * 3.0) * 0.6 + sNoise(vSiteP * 11.0) * 0.4;
  float dust = (1.0 - smoothstep(0.0, 2.0, vSiteP.y)) * (0.5 + 0.45 * blot) + smoothstep(0.6, 0.95, n.y) * (0.25 + 0.35 * blot);
  float streak = smoothstep(0.55, 0.9, sNoise(vec3(vSiteP.x * 6.0 + vSiteP.z * 6.0, vSiteP.y * 0.7, 0.0))) * (1.0 - abs(n.y));
  float seam = 0.0;
  ${
    seams
      ? `vec3 sp = abs(fract(vSiteP * 2.0 + 0.5) - 0.5); vec3 an = abs(n);
  float seamU = an.x > 0.7 ? min(sp.y, sp.z) : an.z > 0.7 ? min(sp.x, sp.y) : an.y > 0.7 ? min(sp.x, sp.z) : 1.0;
  seam = 1.0 - smoothstep(0.006, 0.014, seamU);`
      : ''
  }
  diffuseColor.rgb *= (1.0 - 0.24 * streak - 0.1 * (blot - 0.5)) * (1.0 - 0.4 * seam);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.198, 0.19), clamp(dust, 0.0, 0.8));
  roughnessFactor = mix(roughnessFactor, 1.0, clamp(dust, 0.0, 1.0));
}`,
      )
  }
  m.customProgramCacheKey = () => 'site-v3' + (extra.map ? '-map' : '') + (seams ? '' : '-ns')
  return m
}

/** A canvas texture, drawn by `draw` on an n×n canvas. */
function canvasTex(n: number, draw: (g: CanvasRenderingContext2D, n: number) => void, repeat: [number, number] = [1, 1], srgb = true) {
  const c = document.createElement('canvas')
  c.width = c.height = n
  draw(c.getContext('2d')!, n)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = ANISO
  return t
}
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
/** Multi-layer insulation: crinkled foil — facets of light and shade, bright creases. */
const foilTex = (base: [number, number, number]) =>
  canvasTex(
    256,
    (g, n) => {
      g.fillStyle = `rgb(${base.join(',')})`
      g.fillRect(0, 0, n, n)
      for (let i = 0; i < 900; i++) {
        const x = rnd() * n,
          y = rnd() * n,
          r = 4 + rnd() * 22
        const k = 0.55 + rnd() * 0.8
        g.fillStyle = `rgba(${Math.min(255, base[0] * k) | 0},${Math.min(255, base[1] * k) | 0},${Math.min(255, base[2] * k) | 0},0.55)`
        g.beginPath()
        g.moveTo(x, y)
        for (let j = 0; j < 4; j++) g.lineTo(x + (rnd() - 0.5) * r * 2, y + (rnd() - 0.5) * r * 2)
        g.closePath()
        g.fill()
      }
      g.strokeStyle = 'rgba(255,245,220,0.35)'
      g.lineWidth = 1
      for (let i = 0; i < 160; i++) {
        g.beginPath()
        const x = rnd() * n,
          y = rnd() * n
        g.moveTo(x, y)
        g.lineTo(x + (rnd() - 0.5) * 40, y + (rnd() - 0.5) * 40)
        g.stroke()
      }
      // (taped seams)
      g.fillStyle = 'rgba(40,30,15,0.35)'
      g.fillRect(0, n * 0.5 - 2, n, 4)
    },
    [2, 2],
  )
/** White thermal paint: rivet rows along the panel edges, a few access panels, faint tone variation. */
const panelTex = () =>
  canvasTex(
    256,
    (g, n) => {
      g.fillStyle = '#d9d6ce'
      g.fillRect(0, 0, n, n)
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.02 + rnd() * 0.03})`
        g.fillRect(rnd() * n, rnd() * n, 20 + rnd() * 90, 20 + rnd() * 90)
      }
      g.fillStyle = 'rgba(60,60,60,0.55)'
      for (let i = 4; i < n; i += 12) {
        for (const e of [4, n - 4]) {
          g.beginPath()
          g.arc(i, e, 1.4, 0, 7)
          g.arc(e, i, 1.4, 0, 7)
          g.fill()
        }
      }
      g.strokeStyle = 'rgba(40,40,40,0.4)'
      g.lineWidth = 1.5
      for (let i = 0; i < 3; i++) {
        const x = 30 + rnd() * 150,
          y = 30 + rnd() * 150
        g.strokeRect(x, y, 30 + rnd() * 40, 20 + rnd() * 30)
      }
    },
    [1, 1],
  )
/** Solar cells: blue-black cells with silver busbars, the gaps between them light. */
const cellsTex = (rx: number, ry: number) =>
  canvasTex(
    256,
    (g, n) => {
      g.fillStyle = '#a7b0bf'
      g.fillRect(0, 0, n, n)
      const c = n / 8
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) {
          const k = 0.85 + rnd() * 0.3
          g.fillStyle = `rgb(${(16 * k) | 0},${(28 * k) | 0},${(66 * k) | 0})`
          g.fillRect(i * c + 1.5, j * c + 1.5, c - 3, c - 3)
          g.fillStyle = 'rgba(190,200,215,0.55)'
          for (let b = 1; b < 4; b++) g.fillRect(i * c + 1.5, j * c + (b * c) / 4, c - 3, 0.8)
        }
    },
    [rx, ry],
  )
/** A radiator: white panel with its fluid channels running along it. */
const radiatorTex = () =>
  canvasTex(
    128,
    (g, n) => {
      g.fillStyle = '#e4e2dc'
      g.fillRect(0, 0, n, n)
      g.fillStyle = 'rgba(120,120,125,0.55)'
      for (let i = 4; i < n; i += 10) g.fillRect(i, 0, 2.5, n)
      g.fillStyle = 'rgba(80,80,85,0.6)'
      g.fillRect(0, 0, n, 4)
      g.fillRect(0, n - 4, n, 4)
    },
    [3, 1],
  )
/** Sandbags of regolith: rounded rows, offset, in grey-brown cloth. */
const bagsTex = () =>
  canvasTex(
    256,
    (g, n) => {
      g.fillStyle = '#3a3833'
      g.fillRect(0, 0, n, n)
      const h = n / 6
      for (let r = 0; r < 6; r++)
        for (let k = -1; k < 5; k++) {
          const x = k * (n / 4) + (r % 2 ? n / 8 : 0)
          const grad = g.createLinearGradient(0, r * h, 0, r * h + h)
          const t = 0.85 + rnd() * 0.25
          grad.addColorStop(0, `rgb(${(150 * t) | 0},${(145 * t) | 0},${(134 * t) | 0})`)
          grad.addColorStop(1, `rgb(${(92 * t) | 0},${(88 * t) | 0},${(80 * t) | 0})`)
          g.fillStyle = grad
          g.beginPath()
          g.roundRect(x + 2, r * h + 2, n / 4 - 4, h - 4, 10)
          g.fill()
        }
    },
    [3, 1],
  )
/** Hazard stripes. */
const stripeTex = (a: string, b: string, k = 8) =>
  canvasTex(
    64,
    (g, n) => {
      g.fillStyle = a
      g.fillRect(0, 0, n, n)
      g.fillStyle = b
      for (let i = -n; i < n * 2; i += (n / k) * 2) {
        g.beginPath()
        g.moveTo(i, 0)
        g.lineTo(i + n / k, 0)
        g.lineTo(i + n / k - n, n)
        g.lineTo(i - n, n)
        g.closePath()
        g.fill()
      }
    },
    [2, 1],
  )
/** A stencilled label (2:1): the module's name, a line of detail, a stripe — a decal on the hardware. */
const labelTex = (text: string, sub: string) => {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#dcd9d1'
  g.fillRect(0, 0, 512, 256)
  g.fillStyle = '#c5562a'
  g.fillRect(0, 196, 512, 22)
  g.fillStyle = '#1b1d22'
  g.font = "700 92px 'Geist Variable', ui-sans-serif, sans-serif"
  g.fillText(text, 28, 108)
  g.font = "500 26px 'Geist Mono Variable', ui-monospace, monospace"
  g.fillText(sub, 30, 160)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = ANISO
  return t
}

let mats: ReturnType<typeof makeMats> | null = null
function makeMats() {
  const em = (r: number, g: number, b: number, k: number) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b).multiplyScalar(k), toneMapped: false })
  return {
    white: std('#ffffff', 0.55, 0.05, { map: panelTex() }),
    paint: std('#d4d1c9', 0.6, 0),
    foil: std('#ffffff', 0.3, 1, { map: foilTex([201, 146, 58]) }, false),
    foilSilver: std('#ffffff', 0.28, 1, { map: foilTex([190, 192, 196]) }, false),
    alu: std('#b7bcc4', 0.34, 0.85),
    dark: std('#2a2d33', 0.6, 0.35),
    black: std('#121315', 0.5, 0.3, {}, false),
    orange: std('#c9652a', 0.5, 0),
    solar: std('#ffffff', 0.36, 0.2, { map: cellsTex(2, 4) }, false),
    solarTall: std('#ffffff', 0.38, 0.15, { map: cellsTex(2, 10) }, false), // (matte: cells read dark blue, not as a mirror of the Sun)
    radiator: std('#ffffff', 0.45, 0.1, { map: radiatorTex() }, false),
    bags: std('#ffffff', 0.95, 0, { map: bagsTex() }, false),
    regolith: std('#6a6760', 1, 0, {}, false),
    hazard: std('#ffffff', 0.5, 0.1, { map: stripeTex('#e1b43a', '#1b1c1f') }, false),
    glass: std('#3c4a5a', 0.08, 0.7, {}, false),
    window: new THREE.MeshStandardMaterial({
      color: 0x223040,
      roughness: 0.1,
      metalness: 0.5,
      emissive: new THREE.Color(1, 0.72, 0.42),
      emissiveIntensity: 1.6,
    }),
    mirror: std('#e8eef4', 0.05, 1, {}, false),
    cable: std('#26282c', 0.7, 0.2, {}, false),
    labelHab: std('#ffffff', 0.55, 0, { map: labelTex('HAB-1', 'SURFACE HABITAT · CREW 4') }, false),
    labelPwr: std('#ffffff', 0.55, 0, { map: labelTex('FSP-40', 'FISSION SURFACE POWER · 40 kWe') }, false),
    labelLox: std('#ffffff', 0.55, 0, { map: labelTex('LOX', 'OXYGEN · ISRU-2 · 4.2 t') }, false),
    red: em(1, 0.12, 0.08, 6),
    white_l: em(1, 1, 1, 6),
    amber: em(1, 0.6, 0.15, 5),
    green: em(0.2, 1, 0.35, 5),
    blue: em(0.35, 0.6, 1, 5),
  }
}
type Mats = ReturnType<typeof makeMats>

// ── The builder ────────────────────────────────────────────────────────────────────────────────────────
type Anim = (t: number, dt: number) => void
/** A site under construction: parts placed on the ground (heights from the terrain), moving parts, lights. */
class Builder {
  group = new THREE.Group()
  lights: { mesh: THREE.Mesh; period: number; phase: number; on: number }[] = []
  anims: Anim[] = []
  sounds: { kind: SiteSoundKind; at: THREE.Object3D; level: () => number }[] = []
  /** Where the power cable comes in, and the site's own antenna (aimed at the comms hub). */
  port: THREE.Object3D | null = null
  antennas: THREE.Object3D[] = []
  /** The comms hub's tower top (only on that site). */
  hubTop: THREE.Object3D | null = null
  /** Collision: one convex hull per solid part (group-local points), gathered as the parts are baked. */
  hulls: Float32Array[] = []
  private v = new THREE.Vector3()
  constructor(
    readonly index: number,
    readonly ox: number,
    readonly oz: number,
    readonly m: Mats,
  ) {}
  /** Ground height (m, along the station's up) at site-local (x, z). */
  ground(x: number, z: number) {
    const p = stationLocal(this.index, this.ox + x, 0, this.oz + z, this.v)
    groundPoint(p, p)
    return p.sub(STATION_POS[this.index]).dot(STATION_FRAME[this.index].up)
  }
  /** A moving assembly: a group at site-local (x, y over the ground, z), its parts added to it in its own frame. */
  part(x: number, y: number, z: number, parent?: THREE.Object3D) {
    const p = new THREE.Group()
    if (parent) p.position.set(x, y, z)
    else p.position.set(this.ox + x, this.ground(x, z) + y, this.oz + z)
    ;(parent ?? this.group).add(p)
    return p
  }
  /** A mesh: on the ground at (x, z) + y, or (in a part) at (x, y, z) of the part. */
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], into?: THREE.Object3D) {
    const mesh = new THREE.Mesh(geo, mat)
    if (into) mesh.position.set(x, y, z)
    else mesh.position.set(this.ox + x, this.ground(x, z) + y, this.oz + z)
    mesh.rotation.set(...rot)
    mesh.castShadow = mesh.receiveShadow = true
    ;(into ?? this.group).add(mesh)
    return mesh
  }
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0, into?: THREE.Object3D) {
    return this.add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, [0, rotY, 0], into)
  }
  cyl(
    r1: number,
    r2: number,
    h: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rot: [number, number, number] = [0, 0, 0],
    seg = 24,
    into?: THREE.Object3D,
  ) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rot, into)
  }
  /** A strut from a to b (site-local, heights over the ground at each end; or part-local with `into`). */
  rod(a: [number, number, number], b: [number, number, number], r: number, mat: THREE.Material, into?: THREE.Object3D) {
    const A = new THREE.Vector3(a[0], into ? a[1] : this.ground(a[0], a[2]) + a[1], a[2])
    const B = new THREE.Vector3(b[0], into ? b[1] : this.ground(b[0], b[2]) + b[1], b[2])
    const len = A.distanceTo(B)
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat)
    mesh.position.copy(A).lerp(B, 0.5)
    if (!into) mesh.position.add(new THREE.Vector3(this.ox, 0, this.oz))
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())
    mesh.castShadow = true
    ;(into ?? this.group).add(mesh)
    return mesh
  }
  light(mat: THREE.Material, x: number, y: number, z: number, period = 1.6, phase = 0, on = 0.12, size = 0.1, into?: THREE.Object3D) {
    const m = this.add(new THREE.SphereGeometry(size, 10, 8), mat, x, y, z, [0, 0, 0], into)
    m.castShadow = false
    this.lights.push({ mesh: m, period, phase, on })
    return m
  }
  /** A square lattice mast: four legs, girdles and diagonals, from the ground up `h` m, `w` m wide. */
  lattice(x: number, z: number, h: number, w: number, mat: THREE.Material) {
    const g0 = this.ground(x, z)
    const beam = (len: number) => new THREE.BoxGeometry(0.08, len, 0.08)
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      this.add(beam(h), mat, x + (dx * w) / 2, h / 2 + (g0 - this.ground(x + (dx * w) / 2, z + (dz * w) / 2)), z + (dz * w) / 2)
    const levels = Math.round(h / 1.5)
    for (let i = 1; i <= levels; i++) {
      const y = (i * h) / levels + g0
      for (const r of [0, Math.PI / 2])
        for (const s of [-1, 1]) {
          const px = x + (r ? (s * w) / 2 : 0),
            pz = z + (r ? 0 : (s * w) / 2)
          this.add(new THREE.BoxGeometry(w, 0.05, 0.05), mat, px, y - this.ground(px, pz), pz, [0, r, 0])
          const dlen = Math.hypot(w, h / levels)
          this.add(beam(dlen), mat, px, y - h / levels / 2 - this.ground(px, pz), pz, [0, r, Math.atan2(w, h / levels) * s])
        }
    }
  }
  /** A solar panel on a post, tilted toward the low Sun. */
  solar(x: number, z: number, w: number, d: number, rotY = 0) {
    this.cyl(0.06, 0.08, 1.1, this.m.alu, x, 0.55, z)
    const p = this.add(new THREE.BoxGeometry(w, 0.05, d), this.m.solar, x, 1.15, z)
    p.rotation.order = 'YXZ'
    p.rotation.set(-0.55, rotY, 0)
  }
  /** The site's link to the network: a small dish on a mast, aimed later at the comms hub (BaseNetwork). */
  antenna(x: number, z: number, h = 2.4) {
    this.cyl(0.04, 0.05, h, this.m.alu, x, h / 2, z, [0, 0, 0], 10)
    const a = this.part(x, h, z)
    const dish = new THREE.LatheGeometry(
      Array.from({ length: 9 }, (_, i) => new THREE.Vector2((i / 8) * 0.32, ((i / 8) * 0.32) ** 2 * 1.4)),
      24,
    )
    dish.rotateX(Math.PI / 2)
    this.add(dish, this.m.paint, 0, 0, 0.05, [0, 0, 0], a).material = this.m.paint
    this.cyl(0.015, 0.015, 0.25, this.m.dark, 0, 0, 0.18, [Math.PI / 2, 0, 0], 6, a)
    this.cyl(0.05, 0.05, 0.12, this.m.dark, 0, 0, -0.05, [Math.PI / 2, 0, 0], 12, a)
    this.antennas.push(a)
  }
  /** Where the power cable arrives: a junction box on the ground. */
  powerPort(x: number, z: number) {
    this.box(0.5, 0.45, 0.35, this.m.dark, x, 0, z)
    this.box(0.52, 0.06, 0.36, this.m.hazard, x, 0.45, z)
    const p = this.part(x, 0.12, z)
    this.port = p
  }
  sound(kind: SiteSoundKind, at: THREE.Object3D, level: () => number = () => 1) {
    this.sounds.push({ kind, at, level })
  }
  /**
   * Bakes the static parts (direct children) into one mesh per finish; moving assemblies and lights stay
   * as they are.
   */
  finish() {
    const lit = new Set(this.lights.map((l) => l.mesh))
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
    for (const o of [...this.group.children]) {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || lit.has(mesh)) continue
      mesh.updateMatrix()
      const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix)
      // (each part solid on its own, before it's merged with the rest of its finish: a hull round a whole
      // site's merged mesh would wall off the open ground between its parts)
      g.computeBoundingBox()
      const sz = g.boundingBox!.getSize(new THREE.Vector3())
      const dims = [sz.x, sz.y, sz.z].sort((a, b) => a - b)
      const thinWire = dims[1] < 0.06 && dims[2] > 1.2
      if (!thinWire && sz.y > 0.12 && !(mesh.material as THREE.Material).transparent && !(mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
        const pa = g.attributes.position.array as Float32Array
        const step = Math.max(1, Math.floor(pa.length / 3 / 400))
        const pts: number[] = []
        for (let i = 0; i < pa.length / 3; i += step) pts.push(pa[i * 3], pa[i * 3 + 1], pa[i * 3 + 2])
        this.hulls.push(new Float32Array(pts))
      }
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      const list = byMat.get(mesh.material as THREE.Material) ?? []
      list.push(g)
      byMat.set(mesh.material as THREE.Material, list)
      this.group.remove(mesh)
      mesh.geometry.dispose()
    }
    for (const [mat, list] of byMat) {
      const merged = mergeGeometries(list)
      list.forEach((g) => g.dispose())
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, mat)
      mesh.castShadow = mesh.receiveShadow = true
      this.group.add(mesh)
    }
  }
}
const lathe = (pts: [number, number][], seg = 48) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    seg,
  )
/** A smoothed approach to a target angle (rad), wrapping. */
const ease = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k

// ── The sites ──────────────────────────────────────────────────────────────────────────────────────────

/** The crew habitat (About): a rigid surface habitat on legs, bermed in regolith bags, its airlock with suitports. */
function habitat(b: Builder) {
  const m = b.m
  const Y = 3.0 // the hull's axis over the ground
  // Legs and pads.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.rod([sx * 1.4, Y - 1.2, sz * 3], [sx * 2.5, 0.15, sz * 3.6], 0.09, m.alu)
      b.cyl(0.35, 0.42, 0.12, m.alu, sx * 2.5, 0.06, sz * 3.6)
    }
  // The hull: a horizontal cylinder with domed ends, along z.
  b.cyl(2.2, 2.2, 7.6, m.white, 0, Y, 0, [Math.PI / 2, 0, 0], 48)
  for (const s of [-1, 1]) {
    const d = b.add(new THREE.SphereGeometry(2.2, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.white, 0, Y, s * 3.8, [(s * Math.PI) / 2, 0, 0])
    d.scale.set(1, 0.4, 1)
    // (ring frames where the domes meet the barrel)
    b.add(new THREE.TorusGeometry(2.22, 0.07, 8, 48), m.alu, 0, Y, s * 3.8)
  }
  for (const z of [-1.9, 0, 1.9]) b.add(new THREE.TorusGeometry(2.21, 0.05, 6, 48), m.alu, 0, Y, z)
  // Its name on the side.
  b.add(new THREE.PlaneGeometry(2.4, 1.2), m.labelHab, -2.23, Y + 0.4, -1, [0, -Math.PI / 2, 0])
  // Radiation berm: regolith bags banked against the lower hull, both sides and the far end.
  for (const s of [-1, 1]) b.box(1.3, 2.0, 8.6, m.bags, s * 2.55, 0, 0, 0)
  b.box(6.4, 2.0, 1.2, m.bags, 0, 0, -4.6)
  // Roof: radiator panels and the cupola.
  for (const s of [-1, 1]) {
    const r = b.add(new THREE.BoxGeometry(2.4, 0.05, 5.5), m.radiator, s * 1.6, Y + 2.1, -0.6, [0, 0, s * 0.35])
    r.castShadow = true
  }
  b.cyl(0.9, 1.0, 0.7, m.white, 0, Y + 2.45, 2.2, [0, 0, 0], 6)
  b.cyl(0.95, 0.95, 0.06, m.alu, 0, Y + 2.82, 2.2, [0, 0, 0], 6)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    b.add(new THREE.PlaneGeometry(0.7, 0.42), m.window, Math.cos(a) * 0.93, Y + 2.45, 2.2 + Math.sin(a) * 0.93, [0, -a + Math.PI / 2, 0])
  }
  // Airlock: a short cylinder off the side, porch and steps down; two suitports with suits docked on them.
  const AX = 3.6
  b.cyl(1.15, 1.15, 2.4, m.white, AX, Y - 0.6, 1.2, [0, 0, Math.PI / 2], 32)
  b.cyl(1.2, 1.2, 0.1, m.alu, AX + 1.2, Y - 0.6, 1.2, [0, 0, Math.PI / 2], 32)
  b.box(2.6, 0.12, 2.4, m.dark, AX + 0.6, Y - 1.85, 1.2)
  for (let i = 0; i < 5; i++) b.box(0.9, 0.08, 2.0, m.hazard, AX + 2.2 + i * 0.32, Y - 1.85 - (i + 1) * 0.22, 1.2)
  for (const dz of [-0.45, 0.45]) {
    b.add(new THREE.TorusGeometry(0.36, 0.06, 8, 24), m.dark, AX + 1.27, Y - 0.45, 1.2 + dz, [0, Math.PI / 2, 0])
    // the suit, docked back-first: its life-support pack, arms, legs
    b.box(0.45, 0.9, 0.6, m.paint, AX + 1.55, Y - 0.95, 1.2 + dz)
    b.cyl(0.11, 0.1, 0.7, m.paint, AX + 1.8, Y - 0.9, 1.2 + dz - 0.32, [0, 0, 0], 10)
    b.cyl(0.11, 0.1, 0.7, m.paint, AX + 1.8, Y - 0.9, 1.2 + dz + 0.32, [0, 0, 0], 10)
    b.cyl(0.12, 0.11, 0.85, m.paint, AX + 1.75, Y - 1.6, 1.2 + dz - 0.12, [0, 0, 0], 10)
    b.cyl(0.12, 0.11, 0.85, m.paint, AX + 1.75, Y - 1.6, 1.2 + dz + 0.12, [0, 0, 0], 10)
  }
  // The suitport hatch that opens now and then, and the airlock's status light.
  const hatch = b.part(AX + 1.28, Y - 0.45 + 0.9, 1.2)
  b.add(new THREE.CircleGeometry(0.3, 20), m.alu, 0, 0, 0, [0, Math.PI / 2, 0], hatch)
  const status = b.light(m.green, AX + 1.3, Y + 0.35, 1.2, 1, 0, 1, 0.07)
  const amber = b.light(m.amber, AX + 1.3, Y + 0.35, 1.55, 1, 0, 1, 0.07)
  b.light(m.red, 0, Y + 2.95, 2.2, 1.8, 0, 0.1, 0.08)
  b.anims.push((t) => {
    // Every ~40 s the airlock cycles: amber while it does, the hatch swinging open and shut.
    const c = t % 40
    const cycling = c > 30
    status.scale.setScalar(cycling ? 1e-6 : 1)
    amber.scale.setScalar(cycling && Math.sin(t * 6) > 0 ? 1 : 1e-6)
    const open = c > 33 && c < 37 ? Math.sin(((c - 33) / 4) * Math.PI) : 0
    hatch.rotation.y = open * 1.4
  })
  b.antenna(-2.6, 3.8, 3.2)
  b.powerPort(-2.6, -5.2)
  b.sound('life', hatch)
}

/** The power station (Certifications): a fission reactor in its berm under a radiator crown, and a VSAT tower. */
function power(b: Builder) {
  const m = b.m
  // The reactor: core shielded in a regolith berm, a mast carrying its radiator wings.
  b.cyl(2.8, 3.3, 1.4, m.bags, 0, 0.7, 0, [0, 0, 0], 40)
  b.cyl(1.0, 1.0, 1.5, m.foilSilver, 0, 1.45, 0, [0, 0, 0], 32)
  b.cyl(1.05, 1.05, 0.12, m.alu, 0, 2.2, 0, [0, 0, 0], 32)
  b.cyl(0.22, 0.28, 6.5, m.alu, 0, 4.9, 0, [0, 0, 0], 16)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const r = b.add(new THREE.BoxGeometry(0.05, 4.2, 1.7), m.radiator, Math.cos(a) * 1.15, 5.5, Math.sin(a) * 1.15, [0, -a, 0])
    r.castShadow = true
    b.rod([Math.cos(a) * 0.25, 3.4, Math.sin(a) * 0.25], [Math.cos(a) * 1.1, 3.4, Math.sin(a) * 1.1], 0.03, m.alu)
  }
  b.add(new THREE.PlaneGeometry(2.2, 1.1), m.labelPwr, 0, 1.25, 3.05, [0, 0, 0])
  b.light(m.green, 0, 8.25, 0, 3, 0, 0.5, 0.09)
  b.light(m.red, 0.4, 2.35, 0, 1.2, 0.3, 0.1, 0.06)
  // Power management and distribution: a cabinet with fins, cable ports.
  b.box(1.6, 1.2, 0.9, m.white, -4, 0, 1.5)
  for (let i = 0; i < 7; i++) b.box(0.04, 0.9, 0.7, m.alu, -4.65 + i * 0.22, 1.2, 1.5)
  b.box(1.62, 0.08, 0.92, m.hazard, -4, 0.0, 1.5)
  b.powerPort(-4, 2.4)
  // The VSAT tower: a tall mast, vertical solar blankets on booms, turning to keep face-on to the Sun.
  const VX = 5,
    VZ = -2
  b.cyl(0.6, 0.7, 0.5, m.dark, VX, 0.25, VZ, [0, 0, 0], 24)
  b.cyl(0.16, 0.2, 13, m.alu, VX, 6.7, VZ, [0, 0, 0], 16)
  const vsat = b.part(VX, 3, VZ)
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(1.7, 9, 0.03), m.solarTall, s * 1.05, 4.6, 0, [0, 0, 0], vsat)
    b.box(2.1, 0.08, 0.08, m.alu, s * 1.05, -0.04, 0, 0, vsat)
    b.box(2.1, 0.08, 0.08, m.alu, s * 1.05, 9.1, 0, 0, vsat)
  }
  b.light(m.red, VX, 13.3, VZ, 2, 0.5, 0.12, 0.1)
  // (turns toward the Sun: in the sky over this site; a slow servo, a little hunting)
  const sun = new THREE.Vector3(),
    q = new THREE.Quaternion()
  b.anims.push((t, dt) => {
    vsat.updateWorldMatrix(true, false)
    q.copy(vsat.parent!.getWorldQuaternion(new THREE.Quaternion())).invert()
    sun.copy(skyFrame.sun).applyQuaternion(q)
    const want = Math.atan2(sun.x, sun.z) + 0.03 * Math.sin(t * 0.2)
    vsat.rotation.y = ease(vsat.rotation.y, want, 1 - Math.exp(-dt * 0.3))
  })
  b.antenna(-5.5, -2.5)
  b.sound('hum', vsat)
}

/** The comms hub (Contact): a 6 m dish holding Earth, the LTE tower, the laser terminal, an equipment shelter. */
function comms(b: Builder) {
  const m = b.m
  // The dish: pedestal, an azimuth turret, the elevation yoke, the bowl and its feed.
  b.cyl(0.9, 1.1, 1.0, m.white, 0, 0.5, 0, [0, 0, 0], 32)
  b.cyl(0.55, 0.6, 1.8, m.white, 0, 1.9, 0, [0, 0, 0], 24)
  const az = b.part(0, 2.9, 0)
  b.box(1.6, 0.5, 1.0, m.white, 0, 0, 0, 0, az)
  for (const s of [-1, 1]) b.box(0.18, 1.4, 0.5, m.white, s * 0.75, 0.4, 0, 0, az)
  const el = b.part(0, 1.4, 0, az)
  const bowl = lathe(
    Array.from({ length: 25 }, (_, i) => [(i / 24) * 3, ((i / 24) * 3) ** 2 / (4 * 2.2)] as [number, number]),
    72,
  )
  bowl.rotateX(Math.PI / 2) // (opening along +z: the yoke's pointing axis)
  const bm = b.add(bowl, m.paint, 0, 0, 0.3, [0, 0, 0], el)
  bm.material = m.paint
  ;(bm.material as THREE.Material).side = THREE.DoubleSide
  b.add(new THREE.TorusGeometry(3, 0.05, 6, 72), m.alu, 0, 0, 0.3 + 9 / 8.8, [0, 0, 0], el)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4
    b.rod([Math.cos(a) * 2.6, Math.sin(a) * 2.6, 0.3 + 6.76 / 8.8], [0, 0, 2.5], 0.03, m.alu, el)
  }
  b.cyl(0.18, 0.12, 0.45, m.dark, 0, 0, 2.6, [Math.PI / 2, 0, 0], 16, el)
  // (holds Earth: servo-smooth, with small corrections)
  const earth = new THREE.Vector3(),
    q = new THREE.Quaternion()
  let nextNudge = 0,
    nudge = 0
  b.anims.push((t, dt) => {
    az.parent!.updateWorldMatrix(true, false)
    q.copy(az.parent!.getWorldQuaternion(new THREE.Quaternion())).invert()
    earth.copy(skyFrame.earth).applyQuaternion(q)
    if (t > nextNudge) {
      nextNudge = t + 6 + Math.random() * 8
      nudge = (Math.random() - 0.5) * 0.02
    }
    az.rotation.y = ease(az.rotation.y, Math.atan2(earth.x, earth.z) + nudge, 1 - Math.exp(-dt * 0.8))
    el.rotation.x = ease(el.rotation.x, -Math.asin(THREE.MathUtils.clamp(earth.y, -1, 1)) + nudge, 1 - Math.exp(-dt * 0.8))
  })
  // The LTE tower: a lattice mast, three sector antennas at the top, an obstruction light.
  const TX = -5.5,
    TZ = 2
  b.box(1.6, 0.25, 1.6, m.dark, TX, 0, TZ)
  b.lattice(TX, TZ, 10, 0.9, m.alu)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    b.box(0.3, 1.4, 0.12, m.white, TX + Math.cos(a) * 0.65, 8.6, TZ + Math.sin(a) * 0.65, -a + Math.PI / 2)
  }
  b.light(m.red, TX, 10.25, TZ, 1.5, 0, 0.5, 0.12)
  b.hubTop = b.part(TX, 9.4, TZ)
  // The laser terminal: a pier and a turret with its telescope, holding its link.
  b.cyl(0.25, 0.3, 1.4, m.white, 3.6, 0.7, 3.2, [0, 0, 0], 16)
  const turret = b.part(3.6, 1.5, 3.2)
  b.cyl(0.3, 0.3, 0.3, m.foil, 0, 0, 0, [0, 0, 0], 20, turret)
  b.cyl(0.14, 0.14, 0.7, m.black, 0, 0.25, 0.25, [Math.PI / 3, 0, 0], 16, turret)
  b.anims.push((t) => (turret.rotation.y = 0.6 + 0.01 * Math.sin(t * 0.7)))
  // The equipment shelter, with its radiator.
  b.box(2.4, 1.6, 1.8, m.white, -1.5, 0, -4)
  b.add(new THREE.BoxGeometry(2.2, 0.04, 1.4), m.radiator, -1.5, 1.85, -4, [0.2, 0, 0])
  b.light(m.green, -0.25, 1.3, -3.08, 1, 0, 0.5, 0.05)
  b.light(m.amber, -0.45, 1.3, -3.08, 0.7, 0.3, 0.3, 0.05)
  b.powerPort(-1.5, -5.4)
  b.sound('servo', az)
}

/** The ice prospecting drill (Experience): a rotary-percussive drill on a lander-style deck, a mass spectrometer. */
function drill(b: Builder) {
  const m = b.m
  const D = 1.4 // the deck's height
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      b.rod([sx * 1.1, D, sz * 1.1], [sx * 1.6, 0.1, sz * 1.6], 0.07, m.alu)
      b.cyl(0.3, 0.34, 0.1, m.alu, sx * 1.6, 0.05, sz * 1.6)
    }
  b.box(2.6, 0.9, 2.6, m.foil, 0, D, 0)
  b.box(2.7, 0.08, 2.7, m.white, 0, D + 0.9, 0)
  // The drill tower: a mast off the deck's edge, its carriage riding it, the drill string going down.
  const MX = 1.55
  b.box(0.18, 3.4, 0.3, m.alu, MX, D - 0.6, 0)
  b.box(0.5, 0.12, 0.5, m.dark, MX, D + 2.8, 0)
  const carriage = b.part(MX + 0.2, D + 2.2, 0)
  b.box(0.42, 0.5, 0.42, m.white, 0, -0.25, 0, 0, carriage)
  b.box(0.44, 0.08, 0.44, m.hazard, 0, 0.18, 0, 0, carriage)
  const string = b.part(0, -0.25, 0, carriage)
  b.cyl(0.035, 0.035, 3.2, m.alu, 0, -1.6, 0, [0, 0, 0], 10, string)
  for (let k = 0; k < 6; k++) b.cyl(0.05, 0.05, 0.06, m.dark, 0, -0.4 - k * 0.5, 0, [0, 0, 0], 10, string) // (flutes)
  // The cuttings: a low cone round the hole, grown as it drills.
  const pile = b.part(MX + 0.2, 0, 0)
  b.add(new THREE.ConeGeometry(0.6, 0.25, 24), m.regolith, 0, 0.12, 0, [0, 0, 0], pile)
  // The mass spectrometer and its instrument box; a core rack; a solar array; the light.
  b.box(0.8, 0.5, 0.6, m.foilSilver, -0.6, D + 0.98, 0.5)
  b.box(0.5, 0.35, 0.5, m.white, 0.5, D + 0.98, -0.7)
  b.box(1.6, 0.6, 0.7, m.dark, -2.6, 0, 2.4)
  for (let k = 0; k < 4; k++) b.cyl(0.05, 0.05, 1.4, m.regolith, -2.6, 0.5, 2.15 + k * 0.17, [0, 0, Math.PI / 2], 10)
  b.solar(-2.4, -2.2, 2.2, 1.2, 0.3)
  const work = b.light(m.amber, MX + 0.2, D + 3.0, 0, 0.8, 0, 0.5, 0.07)
  // (drills in steps: down a metre over ~18 s, turning, then out fast to clear the cuttings)
  const st = { depth: 0, plunging: 0 }
  b.anims.push((t, dt) => {
    const c = t % 26
    const down = c < 18 ? c / 18 : 1 - (c - 18) / 3
    st.plunging = c < 18 ? 1 : 0
    carriage.position.y = b.ground(MX + 0.2, 0) + D + 2.2 - Math.max(0, Math.min(1, down)) * 1.1
    string.rotation.y += dt * (c < 18 ? 9 : 2)
    pile.scale.setScalar(0.7 + 0.3 * Math.min(1, ((t / 26) % 6) / 6 + down * 0.2))
    work.scale.setScalar(st.plunging ? 1 : 1e-6)
  })
  b.antenna(-1.2, -2.8)
  b.powerPort(2.6, 2.6)
  b.sound('drill', carriage, () => st.plunging)
}

/** The ISRU plant (Projects): an excavator, a hopper and oxygen reactor, LOX storage, a regolith 3D-printer. */
function isru(b: Builder) {
  const m = b.m
  // Hopper on its legs, feeding the reactor.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.rod([-2 + sx * 0.7, 0, -1 + sz * 0.7], [-2 + sx * 0.6, 2.2, -1 + sz * 0.6], 0.06, m.alu)
  const hop = b.add(new THREE.CylinderGeometry(1.0, 0.25, 1.2, 4), m.white, -2, 2.6, -1, [0, Math.PI / 4, 0])
  hop.castShadow = true
  b.cyl(1.1, 1.1, 1.6, m.foil, -2, 0.8, 1.6, [0, 0, 0], 28)
  b.cyl(1.15, 1.15, 0.1, m.alu, -2, 1.65, 1.6, [0, 0, 0], 28)
  b.rod([-2, 1.9, -1], [-2, 1.4, 0.7], 0.08, m.alu)
  b.rod([-0.9, 1.0, 1.6], [0.9, 1.0, 1.6], 0.07, m.alu)
  // Liquefier, and the LOX tanks on their saddles.
  b.box(1.0, 1.1, 1.0, m.white, 1.4, 0, 1.6)
  for (const z of [3.3, 5.0]) {
    b.cyl(0.75, 0.75, 3.6, m.white, 2.2, 1.0, z, [0, 0, Math.PI / 2], 32)
    for (const s of [-1, 1]) {
      const cap = b.add(new THREE.SphereGeometry(0.75, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.white, 2.2 + s * 1.8, 1.0, z, [0, 0, (-s * Math.PI) / 2])
      cap.scale.set(1, 0.45, 1)
      b.box(0.3, 0.4, 1.2, m.alu, 2.2 + s * 1.1, 0, z)
    }
  }
  b.add(new THREE.PlaneGeometry(1.6, 0.8), m.labelLox, 2.2, 1.85, 5.76, [-0.6, 0, 0])
  b.light(m.green, 1.4, 1.25, 2.12, 2, 0, 0.6, 0.05)
  // The 3D-printer: a gantry over a printed berm (rings of sintered regolith, the newest course unfinished).
  const PX = -3,
    PZ = -5.5
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(0.15, 2.4, 0.15, m.alu, PX + sx * 2, 0, PZ + sz * 1.6)
  for (const sz of [-1, 1]) b.box(4.2, 0.15, 0.15, m.alu, PX, 2.4, PZ + sz * 1.6)
  for (let k = 0; k < 6; k++)
    b.add(new THREE.TorusGeometry(1.1, 0.14, 6, 40, k === 5 ? Math.PI * 1.3 : Math.PI * 2), m.regolith, PX, 0.12 + k * 0.2, PZ, [Math.PI / 2, 0, 0])
  const bridge = b.part(PX, 2.4, PZ)
  b.box(0.2, 0.15, 3.3, m.dark, 0, 0, 0, 0, bridge)
  const head = b.part(0, 0, 0, bridge)
  b.box(0.3, 0.35, 0.3, m.white, 0, -0.35, 0, 0, head)
  b.cyl(0.04, 0.02, 0.6, m.dark, 0, -0.8, 0, [0, 0, 0], 8, head)
  const nozzle = b.light(m.amber, 0, -1.1, 0, 0.3, 0, 0.6, 0.05, head)
  void nozzle
  b.anims.push((t) => {
    // (traces the ring it's printing)
    const a = t * 0.35
    bridge.position.x = b.ox + PX + Math.cos(a) * 1.1
    head.position.z = Math.sin(a) * 1.1
  })
  // The excavator: shuttling between its digging ground and the hopper, its bucket drums turning.
  const ex = b.part(4, 0.35, -2)
  b.box(1.8, 0.5, 1.0, m.white, 0, 0, 0, 0, ex)
  b.box(1.82, 0.06, 1.02, m.hazard, 0, 0.5, 0, 0, ex)
  const drums: THREE.Object3D[] = []
  for (const s of [-1, 1]) {
    const arm = b.part(s * 1.0, 0.25, 0, ex)
    b.box(0.5, 0.1, 0.12, m.alu, s * 0.2, 0, 0.45, 0, arm)
    b.box(0.5, 0.1, 0.12, m.alu, s * 0.2, 0, -0.45, 0, arm)
    const drum = b.part(s * 0.45, 0, 0, arm)
    b.cyl(0.35, 0.35, 0.95, m.dark, 0, 0, 0, [Math.PI / 2, 0, 0], 20, drum)
    for (let k = 0; k < 8; k++)
      b.box(0.08, 0.12, 0.95, m.alu, Math.cos((k / 8) * Math.PI * 2) * 0.37, Math.sin((k / 8) * Math.PI * 2) * 0.37, -0.475, 0, drum).rotation.z =
        (k / 8) * Math.PI * 2
    drums.push(drum)
  }
  for (const s of [-1, 1]) for (const z of [-0.55, 0.55]) b.cyl(0.25, 0.25, 0.14, m.black, s * 0.6, -0.1, z, [Math.PI / 2, 0, 0], 16, ex)
  const exBeacon = b.light(m.amber, 0, 0.7, 0, 0.9, 0, 0.4, 0.06, ex)
  void exBeacon
  const st = { digging: 0 }
  const g0 = b.ground(4, -2)
  b.anims.push((t, dt) => {
    // 30 s cycle: dig in place (drums turning hard), drive to the hopper, dump, drive back.
    const c = t % 30
    const x = c < 12 ? 4 : c < 18 ? 4 - ((c - 12) / 6) * 4.6 : c < 22 ? -0.6 : -0.6 + ((c - 22) / 8) * 4.6
    ex.position.x = b.ox + x
    ex.position.y = g0 + 0.35 + (c < 12 ? 0.02 * Math.sin(t * 20) : 0)
    st.digging = c < 12 ? 1 : 0.3
    for (const d of drums) d.rotation.z += dt * (c < 12 ? 6 : c >= 18 && c < 22 ? -8 : 0.5)
  })
  b.antenna(4.5, 4)
  b.powerPort(0, 0.2)
  b.sound('grind', ex, () => st.digging)
  b.sound('pump', hop)
}

/** The science station (Skills): seismometer, retroreflector, environment mast, the sample rover and its arm. */
function science(b: Builder) {
  const m = b.m
  // The seismometer under its thermal blanket, a cable to the central station.
  const seis = b.add(new THREE.SphereGeometry(0.55, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.foil, -3, 0, 1.5)
  seis.scale.set(1, 0.55, 1)
  b.light(m.green, -3, 0.33, 1.5, 2.5, 0, 0.15, 0.04)
  // The central station: electronics box under foil, a solar panel, an antenna.
  b.box(1.0, 0.6, 0.8, m.foil, 0, 0, 0)
  b.box(1.02, 0.05, 0.82, m.white, 0, 0.6, 0)
  b.solar(1.6, 0.8, 1.8, 1.0)
  b.rod([-0.5, 0.05, 0.2], [-2.5, 0.05, 1.4], 0.02, m.cable)
  // The laser retroreflector: a panel of corner cubes on its legs, tilted at Earth.
  b.rod([-2.4, 0, -2.3], [-2.4, 0.55, -2.3], 0.03, m.alu)
  b.rod([-1.6, 0, -2.3], [-1.6, 0.8, -2.3], 0.03, m.alu)
  const rr = b.add(new THREE.BoxGeometry(1.0, 0.06, 0.6), m.mirror, -2, 0.75, -2.3, [0, 0, 0.45])
  rr.castShadow = true
  // The environment mast: dust, radiation, plasma sensors on a head that turns.
  b.cyl(0.05, 0.06, 3.2, m.alu, 2.6, 1.6, -1.8, [0, 0, 0], 10)
  const sens = b.part(2.6, 3.25, -1.8)
  b.box(0.4, 0.25, 0.3, m.white, 0, 0, 0, 0, sens)
  b.cyl(0.08, 0.08, 0.25, m.dark, 0.25, 0.12, 0, [0, 0, Math.PI / 2], 10, sens)
  b.cyl(0.12, 0.02, 0.14, m.paint, -0.22, 0.12, 0, [0, 0, -Math.PI / 2], 12, sens)
  b.anims.push((t) => (sens.rotation.y = t * 0.25))
  // The sample rover: a small six-wheeled lab, its arm reaching to the ground, scanning, stowing.
  const rv = b.part(0.5, 0.45, -3.2)
  b.box(1.5, 0.5, 0.9, m.white, 0, 0, 0, 0, rv)
  b.box(1.52, 0.05, 0.92, m.foil, 0, 0.5, 0, 0, rv)
  for (const x of [-0.6, 0, 0.6]) for (const z of [-0.5, 0.5]) b.cyl(0.18, 0.18, 0.12, m.black, x, -0.2, z, [Math.PI / 2, 0, 0], 16, rv)
  const shoulder = b.part(0.55, 0.55, 0, rv)
  b.cyl(0.08, 0.08, 0.12, m.dark, 0, 0, 0, [0, 0, 0], 12, shoulder)
  const upper = b.part(0, 0.06, 0, shoulder)
  b.box(0.08, 0.08, 0.7, m.alu, 0, 0, 0.35, 0, upper)
  const fore = b.part(0, 0, 0.7, upper)
  b.box(0.07, 0.07, 0.6, m.alu, 0, 0, 0.3, 0, fore)
  const wrist = b.part(0, 0, 0.6, fore)
  b.box(0.12, 0.12, 0.14, m.dark, 0, -0.06, 0.05, 0, wrist)
  const scan = b.light(m.blue, 0, -0.12, 0.1, 0.2, 0, 0.5, 0.035, wrist)
  b.anims.push((t) => {
    // 20 s: reach out and down (8 s), hold and scan (5 s), lift and stow (7 s)
    const c = t % 20
    const k = c < 8 ? c / 8 : c < 13 ? 1 : 1 - (c - 13) / 7
    const e = k * k * (3 - 2 * k)
    shoulder.rotation.y = -0.9 * e
    upper.rotation.x = -0.6 + 1.15 * e
    fore.rotation.x = 0.9 - 0.4 * e
    wrist.rotation.x = 0.5 * e
    scan.scale.setScalar(c >= 8 && c < 13 && Math.sin(t * 9) > 0 ? 1 : 1e-6)
  })
  b.antenna(-1.2, 3)
  b.powerPort(1.2, 2.2)
  b.sound('servo', rv)
}

/** The radio observatory (Education): crossed dipoles across the ground, a receiver hub, an optical telescope. */
function observatory(b: Builder) {
  const m = b.m
  // The dipole array: eight crossed dipoles on a ring and the centre, cabled to the hub.
  const pts: [number, number][] = [[0, 0]]
  for (let i = 0; i < 7; i++) pts.push([Math.cos((i / 7) * Math.PI * 2) * 6.5, Math.sin((i / 7) * Math.PI * 2) * 6.5])
  for (const [x, z] of pts) {
    b.box(0.3, 0.18, 0.3, m.foilSilver, x, 0, z)
    for (const a of [0, Math.PI / 2]) b.cyl(0.012, 0.012, 4.2, m.alu, x, 0.06, z, [Math.PI / 2, a, 0], 6)
    b.light(m.green, x, 0.22, z, 3, x * 0.1, 0.08, 0.03)
  }
  b.box(1.4, 1.0, 1.0, m.white, 2.2, 0, 2.2)
  b.add(new THREE.BoxGeometry(1.2, 0.04, 0.9), m.radiator, 2.2, 1.1, 2.2, [0.25, 0, 0])
  for (const [x, z] of pts.slice(1)) b.rod([x * 0.95, 0.04, z * 0.95], [x * 0.1 + 2.2 * 0.9, 0.04, z * 0.1 + 2.2 * 0.9], 0.012, m.cable)
  // The optical telescope: a pier, a fork mount slewing in azimuth, an open truss tube tilting.
  const TX = -3.5,
    TZ = -3.2
  b.cyl(0.35, 0.45, 1.5, m.white, TX, 0.75, TZ, [0, 0, 0], 24)
  const azm = b.part(TX, 1.5, TZ)
  b.cyl(0.42, 0.42, 0.2, m.dark, 0, 0.1, 0, [0, 0, 0], 24, azm)
  for (const s of [-1, 1]) b.box(0.12, 1.0, 0.35, m.white, s * 0.55, 0.2, 0, 0, azm)
  const alt = b.part(0, 0.9, 0, azm)
  b.cyl(0.42, 0.42, 0.18, m.black, 0, -0.55, 0, [0, 0, 0], 32, alt)
  b.cyl(0.36, 0.36, 0.02, m.mirror, 0, -0.45, 0, [0, 0, 0], 32, alt)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    b.rod([Math.cos(a) * 0.38, -0.5, Math.sin(a) * 0.38], [Math.cos(a + 0.5) * 0.32, 1.1, Math.sin(a + 0.5) * 0.32], 0.018, m.alu, alt)
  }
  b.add(new THREE.TorusGeometry(0.34, 0.03, 6, 32), m.alu, 0, 1.1, 0, [Math.PI / 2, 0, 0], alt)
  b.cyl(0.36, 0.36, 0.5, m.black, 0, 1.35, 0, [0, 0, 0], 32, alt).material = m.black
  b.cyl(0.08, 0.08, 0.12, m.dark, 0, 1.0, 0, [0, 0, 0], 12, alt)
  // (slews to a target, holds it ~20 s, moves on)
  const tgt = { az: 0.4, alt: 0.6, next: 0 }
  b.anims.push((t, dt) => {
    if (t > tgt.next) {
      tgt.next = t + 18 + Math.random() * 10
      tgt.az = Math.random() * Math.PI * 2
      tgt.alt = 0.25 + Math.random() * 0.9
    }
    azm.rotation.y = ease(azm.rotation.y, tgt.az, 1 - Math.exp(-dt * 0.4))
    alt.rotation.x = alt.rotation.x + (tgt.alt - alt.rotation.x) * (1 - Math.exp(-dt * 0.4))
  })
  b.antenna(4.5, -2.5)
  b.powerPort(3.4, 3.2)
  b.sound('servo', azm, () => Math.min(1, Math.abs(Math.atan2(Math.sin(tgt.az - azm.rotation.y), Math.cos(tgt.az - azm.rotation.y))) * 4))
}

export const SITES: Record<string, { build: (b: Builder) => void; at: [number, number] }> = {
  about: { build: habitat, at: [-10, 5] },
  skills: { build: science, at: [-8, -6] },
  projects: { build: isru, at: [9, 6] },
  experience: { build: drill, at: [-9, -4] },
  education: { build: observatory, at: [9, -5] },
  certifications: { build: power, at: [-9, 6] },
  contact: { build: comms, at: [8, -7] },
}

/** The mission site beside station `index` (in the station's own frame: its group is at the station). */
export function Site({ index }: { index: number }) {
  const site = SITES[STATIONS[index].id]
  const built = useMemo(() => {
    if (!site) return null
    mats ??= makeMats()
    seed = 7 + index * 31
    const b = new Builder(index, site.at[0], site.at[1], mats)
    site.build(b)
    b.finish()
    b.group.userData.noCollide = true
    return b
  }, [index, site])
  // Into the base's network (cables, antennas, sounds) once it stands in the world.
  useEffect(() => {
    if (!built) return
    const id = window.setTimeout(() => {
      built.group.updateWorldMatrix(true, true)
      const world = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
      baseNet.register(STATIONS[index].id, {
        port: built.port ? world(built.port) : null,
        antennas: built.antennas,
        hubTop: built.hubTop ? world(built.hubTop) : null,
      })
      for (const s of built.sounds) registerSiteSound(s.kind, s.at, s.level)
    }, 400)
    return () => window.clearTimeout(id)
  }, [built, index])
  useFrame(({ clock }, rawDt) => {
    if (!built) return
    const t = clock.elapsedTime
    const dt = Math.min(rawDt, 0.1)
    // (scaled, not hidden: hidden objects aren't precompiled behind the loader)
    for (const l of built.lights) if (l.on < 1) l.mesh.scale.setScalar((t + l.phase) % l.period < l.on * l.period + 0.05 ? 1 : 1e-6)
    for (const a of built.anims) a(t, dt)
  })
  if (!built) return null
  return (
    <>
      <primitive object={built.group} />
      {/* Solid part by part (the stations' fitted colliders skip this group: noCollide). */}
      <RigidBody type="fixed" colliders={false}>
        {built.hulls.map((h, i) => (
          <ConvexHullCollider key={i} args={[h]} />
        ))}
      </RigidBody>
    </>
  )
}
