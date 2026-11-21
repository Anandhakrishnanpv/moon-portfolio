import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { STATIONS } from '../../content/stations'
import { groundPoint } from '../world/planet'
import { STATION_FRAME, STATION_POS, stationLocal } from './stationPlace'

/**
 * Each station's mission site: the hardware of a real lunar outpost beside it, one kind per portfolio
 * section — a habitat (About), an Apollo-style science array (Skills), a workshop yard (Projects), a
 * drilling rig (Experience), an observatory (Education), a deep-space dish (Certifications) and a radio
 * beacon tower (Contact). Built from primitives with the finishes of flight hardware — white thermal
 * paint, gold multi-layer insulation, solar cells, anodised and bare aluminium — every part standing on
 * the ground under it, the big ones solid, beacons blinking. (The first station has the lander.)
 */
type Box = { at: [number, number, number]; half: [number, number, number]; rotY?: number }

/**
 * A hardware finish, weathered: regolith dust settled up from the ground (heaviest at the foot, gone by
 * ~1.5 m) and faint grime streaks run down the sides (triplanar noise in the site's own metres) — clean
 * paint read as CG out here. One program for every finish (they differ only in uniforms and maps).
 */
function std(color: string, roughness: number, metalness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
varying vec3 vSiteP;
varying vec3 vSiteN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSiteP = position;
vSiteN = normal;`)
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
  // Regolith dust: kicked up the lower two metres (thickest at the foot, in blotches), settled on every
  // upward face; grime streaks running down the sides; panel seams every half metre (flight hardware is
  // built of panels, and the grid gives a flat white box its scale).
  float dust = (1.0 - smoothstep(0.0, 2.0, vSiteP.y)) * (0.55 + 0.45 * blot) + smoothstep(0.6, 0.95, n.y) * (0.3 + 0.4 * blot);
  float streak = smoothstep(0.55, 0.9, sNoise(vec3(vSiteP.x * 6.0 + vSiteP.z * 6.0, vSiteP.y * 0.7, 0.0))) * (1.0 - abs(n.y));
  vec3 sp = abs(fract(vSiteP * 2.0 + 0.5) - 0.5);
  vec3 an = abs(n);
  float seamU = an.x > 0.7 ? min(sp.y, sp.z) : an.z > 0.7 ? min(sp.x, sp.y) : an.y > 0.7 ? min(sp.x, sp.z) : 1.0;
  float seam = 1.0 - smoothstep(0.006, 0.014, seamU);
  diffuseColor.rgb *= (1.0 - 0.28 * streak - 0.12 * (blot - 0.5)) * (1.0 - 0.45 * seam);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.19, 0.175), clamp(dust, 0.0, 0.85));
  roughnessFactor = mix(roughnessFactor, 1.0, clamp(dust, 0.0, 1.0));
}`,
      )
  }
  m.customProgramCacheKey = () => 'site-v2' + (extra.map ? '-map' : '')
  return m
}
function stripeTexture(a: string, b: string, n = 8) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = a
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = b
  for (let i = 0; i < n; i++) if (i % 2) g.fillRect(0, (i * 64) / n, 64, 64 / n)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function solarTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#14223f'
  g.fillRect(0, 0, 128, 128)
  g.strokeStyle = '#7f8ea8'
  g.lineWidth = 1.5
  for (let i = 0; i <= 8; i++) {
    g.beginPath()
    g.moveTo(i * 16, 0)
    g.lineTo(i * 16, 128)
    g.moveTo(0, i * 16)
    g.lineTo(128, i * 16)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(3, 2)
  return t
}

let mats: ReturnType<typeof makeMats> | null = null
function makeMats() {
  return {
    white: std('#cfccc4', 0.6, 0),
    panel: std('#cfcdc6', 0.42, 0.15),
    foil: std('#c8913a', 0.32, 1),
    alu: std('#b7bcc4', 0.34, 0.85),
    dark: std('#2a2d33', 0.6, 0.35),
    orange: std('#d26e27', 0.5, 0),
    solar: std('#ffffff', 0.25, 0.45, { map: solarTexture() }),
    hazard: std('#ffffff', 0.5, 0.1, { map: stripeTexture('#e1b43a', '#1b1c1f', 10) }),
    dome: std('#d6d3cb', 0.75, 0),
    glass: std('#4c5a6a', 0.12, 0.6),
    red: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(6), toneMapped: false }),
    white_l: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(6), toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0.15).multiplyScalar(5), toneMapped: false }),
  }
}
type Mats = ReturnType<typeof makeMats>

/** A site under construction: parts placed on the ground (heights from the terrain), colliders, lights. */
class Builder {
  group = new THREE.Group()
  boxes: Box[] = []
  lights: { mesh: THREE.Mesh; period: number; phase: number; on: number }[] = []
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
  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], onGround = true) {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(this.ox + x, (onGround ? this.ground(x, z) : 0) + y, this.oz + z)
    mesh.rotation.set(...rot)
    mesh.castShadow = mesh.receiveShadow = true
    this.group.add(mesh)
    return mesh
  }
  box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0, solid = false) {
    const m = this.add(new THREE.BoxGeometry(w, h, d), mat, x, y + h / 2, z, [0, rotY, 0])
    if (solid) {
      // The collider turns with the box, reaches a little into the ground (it may slope) and stands at
      // least 2 m tall: a low crate the wheels could climb is a wall to bump off, not a ramp to hang on
      // (the rover wedged itself on the science station's 0.65 m box doing donuts).
      const bottom = m.position.y - h / 2 - 0.3
      const half = Math.max(h + 0.3, 2) / 2
      this.boxes.push({ at: [m.position.x, bottom + half, m.position.z], half: [w / 2, half, d / 2], rotY })
    }
    return m
  }
  cyl(r1: number, r2: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], seg = 20) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, rot)
  }
  light(mat: THREE.Material, x: number, y: number, z: number, period = 1.6, phase = 0, on = 0.12, size = 0.12) {
    const m = this.add(new THREE.SphereGeometry(size, 10, 8), mat, x, y, z)
    m.castShadow = false
    this.lights.push({ mesh: m, period, phase, on })
  }
  /** A square lattice mast: four legs, girdles and diagonals, from the ground up `h` m, `w` m wide. */
  lattice(x: number, z: number, h: number, w: number, mat: THREE.Material) {
    const g0 = this.ground(x, z)
    const beam = (len: number) => new THREE.BoxGeometry(0.07, len, 0.07)
    for (const [dx, dz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      this.add(beam(h), mat, x + (dx * w) / 2, g0 + h / 2, z + (dz * w) / 2, [0, 0, 0], false)
    const levels = Math.round(h / 1.6)
    for (let i = 1; i <= levels; i++) {
      const y = g0 + (i * h) / levels
      for (const r of [0, Math.PI / 2])
        for (const s of [-1, 1]) {
          const m = this.add(new THREE.BoxGeometry(w, 0.05, 0.05), mat, x + (r ? (s * w) / 2 : 0), y, z + (r ? 0 : (s * w) / 2), [0, r, 0], false)
          m.castShadow = false
          const dlen = Math.hypot(w, h / levels)
          const d = this.add(beam(dlen), mat, x + (r ? (s * w) / 2 : 0), y - h / levels / 2, z + (r ? 0 : (s * w) / 2), [0, r, Math.atan2(w, h / levels) * s], false)
          d.castShadow = false
        }
    }
    this.boxes.push({ at: [this.ox + x, g0 + h / 2, this.oz + z], half: [w / 2, h / 2, w / 2] })
  }
  /**
   * Bakes the parts into one mesh per finish (a site is 40–80 parts: ~10 draw calls instead), leaving the
   * beacons as they are (they blink).
   */
  finish() {
    const lit = new Set(this.lights.map((l) => l.mesh))
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>()
    for (const o of [...this.group.children]) {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || lit.has(mesh)) continue
      mesh.updateMatrix()
      const g = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrix)
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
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
  /** A solar array on a short post: panels tilted toward the low Sun. */
  solar(x: number, z: number, w: number, d: number, rotY = 0) {
    this.cyl(0.06, 0.08, 1.1, this.m.alu, x, 0.55, z)
    const p = this.add(new THREE.BoxGeometry(w, 0.05, d), this.m.solar, x, 1.15, z, [0.55, rotY, 0])
    p.rotation.order = 'YXZ'
    p.rotation.set(-0.55, rotY, 0)
  }
}

// ── The sites ────────────────────────────────────────────────────────────────────────────────────────────
function habitat(b: Builder) {
  const m = b.m
  const dome = b.add(new THREE.SphereGeometry(3.3, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), m.dome, 0, -0.1, 0)
  dome.scale.set(1, 0.82, 1)
  b.cyl(3.4, 3.45, 0.5, m.panel, 0, 0.15, 0, [0, 0, 0], 40)
  b.boxes.push({ at: [b.ox, b.ground(0, 0) + 1.4, b.oz], half: [2.5, 1.5, 2.5] })
  // Airlock: a short horizontal cylinder with its hatch, and the porch.
  b.cyl(0.95, 0.95, 2.6, m.white, 3.9, 1.0, 0, [0, 0, Math.PI / 2])
  b.cyl(0.6, 0.6, 0.06, m.dark, 5.22, 1.0, 0, [0, 0, Math.PI / 2])
  b.box(1.6, 0.12, 1.6, m.hazard, 5.9, 0, 0)
  // Windows band.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    b.add(new THREE.BoxGeometry(0.7, 0.35, 0.05), m.glass, Math.cos(a) * 3.05, 1.55, Math.sin(a) * 3.05, [0, -a + Math.PI / 2, -0.35])
  }
  // Solar arrays, the antenna mast with its light, the mission flag, supply crates.
  b.solar(-4.8, 3.2, 3.2, 1.6, 0.4)
  b.solar(-5.6, -0.6, 3.2, 1.6, 0.2)
  b.cyl(0.05, 0.05, 4.2, m.alu, 2.2, 2.1, -3.4)
  b.cyl(0.4, 0.1, 0.25, m.panel, 2.2, 4.3, -3.4, [0.5, 0, 0])
  b.light(m.red, 2.2, 4.25, -3.4, 2, 0)
  b.cyl(0.025, 0.025, 2.4, m.alu, 4.6, 1.2, 2.6)
  const flag = b.add(new THREE.PlaneGeometry(1.2, 0.75), new THREE.MeshStandardMaterial({ map: stripeTexture('#e9e7e1', '#d26e27', 3), side: THREE.DoubleSide, roughness: 0.8 }), 5.2, 2.05, 2.6)
  flag.castShadow = true
  b.box(0.9, 0.7, 0.7, m.orange, -2.2, 0, -4.1, 0.3, true)
  b.box(0.9, 0.7, 0.7, m.white, -1.1, 0, -4.4, -0.2, true)
}

function science(b: Builder) {
  const m = b.m
  // The central station: an electronics box under gold foil, sunshade, a small dish on a mast.
  b.box(1.6, 0.55, 1.1, m.foil, 0, 0.1, 0, 0, true)
  b.box(1.9, 0.04, 1.4, m.white, 0, 0.75, 0)
  b.cyl(0.04, 0.04, 1.6, m.alu, 0.6, 0.8, 0.4)
  b.cyl(0.55, 0.08, 0.25, m.panel, 0.6, 1.7, 0.4, [0.7, 0, 0.3])
  b.light(m.amber, -0.7, 0.85, 0.5, 1.2, 0.3, 0.1, 0.06)
  // The radioisotope generator: a finned drum.
  b.cyl(0.22, 0.22, 0.6, m.dark, -1.8, 0.3, 0.9)
  for (let i = 0; i < 8; i++) b.box(0.03, 0.55, 0.22, m.dark, -1.8 + Math.cos((i / 8) * 6.28) * 0.28, 0.03, 0.9 + Math.sin((i / 8) * 6.28) * 0.28, (i / 8) * 6.28)
  // Seismometer under its foil skirt; the laser retroreflector array on legs; a spectrometer on a tripod.
  b.cyl(0.35, 0.55, 0.35, m.foil, 3.2, 0.17, -1.4)
  const rr = b.box(1.0, 0.08, 0.9, m.dark, -2.6, 0.45, -2.2, 0.3)
  rr.rotation.x = -0.4
  for (let i = 0; i < 4; i++) b.cyl(0.02, 0.02, 0.5, m.alu, -2.6 + (i % 2 ? 0.4 : -0.4), 0.25, -2.2 + (i < 2 ? 0.35 : -0.35))
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28
    b.cyl(0.025, 0.025, 1.4, m.alu, 2.4 + Math.cos(a) * 0.35, 0.65, 2.4 + Math.sin(a) * 0.35, [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25])
  }
  b.box(0.45, 0.35, 0.3, m.white, 2.4, 1.25, 2.4)
  b.cyl(0.08, 0.08, 0.35, m.dark, 2.4, 1.55, 2.25, [0.8, 0, 0])
  // Cables snaking out to the instruments.
  for (const [x, z] of [
    [3.2, -1.4],
    [-2.6, -2.2],
    [2.4, 2.4],
    [-1.8, 0.9],
  ]) {
    const len = Math.hypot(x, z)
    b.add(new THREE.BoxGeometry(len, 0.02, 0.025), m.dark, x / 2, 0.02, z / 2, [0, -Math.atan2(z, x), 0])
  }
}

function workshop(b: Builder) {
  const m = b.m
  // Cargo containers, stacked and loose, white and orange with hazard bands.
  b.box(2.6, 1.3, 1.4, m.white, 0, 0, 0, 0.1, true)
  b.box(2.6, 0.18, 1.42, m.hazard, 0, 1.0, 0, 0.1)
  b.box(2.4, 1.2, 1.3, m.orange, 0.2, 1.3, 0.1, -0.05, true)
  b.box(1.4, 1.0, 1.4, m.white, 3.1, 0, 1.2, 0.5, true)
  b.box(1.1, 0.8, 1.0, m.foil, -2.4, 0, 1.6, -0.3, true)
  // A gantry crane frame over a work pad.
  b.box(5.2, 0.1, 4.2, m.panel, -1.2, 0, -4.2)
  for (const [x, z] of [
    [-3.4, -6],
    [1, -6],
    [-3.4, -2.4],
    [1, -2.4],
  ])
    b.box(0.16, 3.6, 0.16, m.alu, x, 0, z, 0, true)
  b.box(4.6, 0.22, 0.22, m.orange, -1.2, 3.5, -6)
  b.box(4.6, 0.22, 0.22, m.orange, -1.2, 3.5, -2.4)
  b.box(0.3, 0.3, 3.8, m.dark, -0.4, 3.35, -4.2)
  b.cyl(0.02, 0.02, 1.8, m.dark, -0.4, 2.4, -4.2)
  b.box(1.2, 0.5, 0.8, m.white, -0.4, 0.55, -4.2) // a module on the hook
  b.light(m.amber, -3.4, 3.75, -6, 1.4, 0, 0.18)
  b.light(m.amber, 1, 3.75, -2.4, 1.4, 0.7, 0.18)
  // A spare wheel and parts.
  b.add(new THREE.TorusGeometry(0.3, 0.1, 10, 24), m.dark, 3.6, 0.12, -1.6, [Math.PI / 2, 0, 0.2])
  b.box(0.6, 0.25, 0.4, m.alu, 2.6, 0, -2.4, 0.6)
}

function drill(b: Builder) {
  const m = b.m
  b.lattice(0, 0, 9, 1.6, m.alu)
  b.box(2.2, 0.3, 2.2, m.panel, 0, 0, 0)
  b.cyl(0.12, 0.12, 11, m.dark, 0, 4.2, 0) // the drill string
  b.box(1.0, 0.8, 1.0, m.orange, 0, 9, 0) // the top drive
  b.light(m.red, 0, 10.05, 0, 1.8, 0, 0.15, 0.14)
  // The regolith hopper on legs, a pipe to the processing tanks.
  b.add(new THREE.ConeGeometry(1.3, 1.6, 20, 1, true), m.white, 3.8, 2.4, 1.8, [Math.PI, 0, 0])
  for (const [dx, dz] of [
    [-0.9, -0.9],
    [0.9, -0.9],
    [0.9, 0.9],
    [-0.9, 0.9],
  ])
    b.cyl(0.06, 0.06, 2.6, m.alu, 3.8 + dx, 1.3, 1.8 + dz)
  b.boxes.push({ at: [b.ox + 3.8, b.ground(3.8, 1.8) + 1.6, b.oz + 1.8], half: [1.2, 1.6, 1.2] })
  for (let i = 0; i < 3; i++) {
    b.cyl(0.6, 0.6, 2.2, m.white, -3.2, 0.62, -1.5 + i * 1.4, [Math.PI / 2, 0, 0])
    b.boxes.push({ at: [b.ox - 3.2, b.ground(-3.2, -1.5 + i * 1.4) + 0.9, b.oz - 1.5 + i * 1.4], half: [0.6, 1.0, 1.1] })
  }
  b.add(new THREE.BoxGeometry(6.6, 0.12, 0.12), m.dark, 0.3, 0.35, 0.2, [0, -0.25, 0])
  b.solar(1.5, -3.8, 3.4, 1.6, 0.1)
}

function observatory(b: Builder) {
  const m = b.m
  b.cyl(2.4, 2.5, 2.2, m.white, 0, 1.1, 0, [0, 0, 0], 40)
  // The dome, its slit open on the sky, the telescope inside pointing out of it.
  const dome = b.add(new THREE.SphereGeometry(2.45, 40, 16, 0.3, Math.PI * 2 - 0.6, 0, Math.PI / 2), m.dome, 0, 2.2, 0)
  dome.rotation.y = -Math.PI / 2
  b.cyl(0.45, 0.4, 3.2, m.dark, 0, 3.0, 0.4, [-0.6, 0, 0])
  b.cyl(0.47, 0.47, 0.25, m.alu, 0, 4.25, 1.3, [-0.6, 0, 0])
  b.boxes.push({ at: [b.ox, b.ground(0, 0) + 1.6, b.oz], half: [2.3, 1.6, 2.3] })
  b.box(1.8, 1.5, 1.6, m.panel, 4.2, 0, -1.2, 0.2, true)
  b.box(0.9, 0.05, 0.3, m.glass, 4.2, 1.0, -0.38, 0.2)
  b.solar(-3.8, 2.4, 3.0, 1.5, 0.3)
  b.light(m.red, 0, 4.7, 0, 2.2, 0.5, 0.12, 0.1)
}

function comms(b: Builder) {
  const m = b.m
  // A tilting dish: paraboloid on a yoke on a pedestal.
  b.cyl(0.6, 0.9, 2.6, m.white, 0, 1.3, 0)
  b.box(1.6, 0.5, 1.0, m.panel, 0, 2.6, 0)
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 16; i++) {
    const r = (i / 16) * 3.2
    pts.push(new THREE.Vector2(r, (r * r) / (4 * 2.4)))
  }
  const dish = b.add(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: '#e7e6e2', roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide }), 0, 4.0, 0, [-0.75, 0, 0])
  dish.rotation.order = 'YXZ'
  b.cyl(0.05, 0.05, 2.6, m.alu, 0, 5.0, 0.7, [-0.75, 0, 0])
  b.cyl(0.15, 0.1, 0.4, m.dark, 0, 5.95, 1.6, [-0.75, 0, 0])
  b.boxes.push({ at: [b.ox, b.ground(0, 0) + 2, b.oz], half: [1, 2, 1] })
  // The equipment shelter and its arrays.
  b.box(2.4, 1.8, 1.8, m.white, -4, 0, 1.5, 0.15, true)
  b.box(2.45, 0.15, 1.85, m.hazard, -4, 1.5, 1.5, 0.15)
  b.solar(-4.4, -2.2, 3.4, 1.6, 0)
  b.solar(3.6, 2.6, 3.4, 1.6, 0.5)
  b.light(m.red, 0, 6.2, 1.75, 1.6, 0.2, 0.12)
}

function beacon(b: Builder) {
  const m = b.m
  b.lattice(0, 0, 14, 1.1, m.orange)
  b.box(1.6, 0.25, 1.6, m.panel, 0, 0, 0)
  b.light(m.red, 0, 14.4, 0, 1.4, 0, 0.35, 0.18)
  b.light(m.red, 0, 7.2, 0.6, 1.4, 0.7, 0.35, 0.1)
  // Dipoles and a whip antenna; the battery box, the panel; guy wires.
  for (const y of [10.5, 12.2]) b.box(2.6, 0.05, 0.05, m.alu, 0, y, 0)
  b.cyl(0.02, 0.02, 3, m.alu, 0, 15.5, 0)
  b.box(1.2, 0.8, 0.8, m.white, 2.4, 0, 1.2, 0.3, true)
  b.solar(2.8, -2.2, 3, 1.4, -0.3)
  for (const [x, z] of [
    [6, 0],
    [-3, 5.2],
    [-3, -5.2],
  ]) {
    const len = Math.hypot(x, 12, z)
    const w = b.add(new THREE.BoxGeometry(0.015, len, 0.015), m.dark, x / 2, 6, z / 2)
    w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-x, 12, -z).normalize())
    w.castShadow = false
  }
}

export const SITES: Record<string, { build: (b: Builder) => void; at: [number, number] }> = {
  about: { build: habitat, at: [-10, 5] },
  skills: { build: science, at: [-8, -6] },
  projects: { build: workshop, at: [9, 6] },
  experience: { build: drill, at: [-9, -4] },
  education: { build: observatory, at: [9, -5] },
  certifications: { build: comms, at: [-9, 6] },
  contact: { build: beacon, at: [8, -7] },
}

/** The mission site beside station `index` (in the station's own frame: its group is at the station). */
export function Site({ index }: { index: number }) {
  const site = SITES[STATIONS[index].id]
  const built = useMemo(() => {
    if (!site) return null
    mats ??= makeMats()
    const b = new Builder(index, site.at[0], site.at[1], mats)
    site.build(b)
    b.finish()
    return b
  }, [index, site])
  useFrame(({ clock }) => {
    if (!built) return
    const t = clock.elapsedTime
    // (scaled, not hidden: hidden objects aren't precompiled behind the loader)
    for (const l of built.lights) l.mesh.scale.setScalar((t + l.phase) % l.period < l.on * l.period + 0.05 ? 1 : 1e-6)
  })
  if (!built) return null
  return (
    <>
      <primitive object={built.group} />
      <RigidBody type="fixed" colliders={false}>
        {built.boxes.map((bx, i) => (
          <CuboidCollider key={i} args={bx.half} position={bx.at} rotation={[0, bx.rotY ?? 0, 0]} />
        ))}
      </RigidBody>
    </>
  )
}
