import * as THREE from 'three'
import { ALIEN_GLOW } from './cinema'
import { NOISE_GLSL } from '../../shaders/common'

/**
 * The research hall at the end of the cave: where they watch Earth from. A vault ~32 m across and 11 m
 * high, cut from the lava tube and fitted out:
 *  - a deck of dark alien metal over the floor, its plates parted by seams of their light;
 *  - ribs every few metres following the vault, a strip of light along each (not solid: the rock is);
 *  - a raised dais at one side where the great hologram of Earth turns (caveEvidence.ts puts it there);
 *  - a ring of slanted consoles round the dais, their screens running with glyphs and Earth's data;
 *  - tall specimen tubes along the walls, lit liquid in them and something of ours floating in each — a
 *    satellite, a helmet, a glove, a flag's scrap, a camera, a rock from Earth;
 *  - a great observation instrument, a telescope on a fork mount, aimed up through the rock at Earth;
 *  - cables across the deck, and holo panels hanging in the air round the hologram.
 * Lit by its own glow only (a light here would cost every material in the scene); the headlamp finds the
 * rest.
 */
export type HallFrame = { p: THREE.Vector3; up: THREE.Vector3; along: THREE.Vector3; side: THREE.Vector3; w: number; h: number }
type Frame = (i: number) => HallFrame
/** The floor point at fractional index i, `across` m to the side (as Cave.tsx `place`). */
type Place = (i: number, across: number) => { p: THREE.Vector3; up: THREE.Vector3; along: THREE.Vector3; side: THREE.Vector3 }

const AG = ALIEN_GLOW
const agv = `vec3(${AG.r.toFixed(3)}, ${AG.g.toFixed(3)}, ${AG.b.toFixed(3)})`
/** x across, y up, z back down the hall (toward whoever comes in). */
const basis = (f: { up: THREE.Vector3; side: THREE.Vector3 }) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.side, f.up, new THREE.Vector3().crossVectors(f.side, f.up)))

export type Solid = { p: THREE.Vector3; up: THREE.Vector3; r: number; h: number }

export function buildFacility(frame: Frame, place: Place, i0: number, i1: number, dais: { i: number; across: number }) {
  const root = new THREE.Group()
  const geos: THREE.BufferGeometry[] = []
  const mats: THREE.Material[] = []
  const keep = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g)
  const keepM = <T extends THREE.Material>(m: T) => (mats.push(m), m)
  const uT = { value: 0 }
  const solids: Solid[] = []
  const updates: ((t: number) => void)[] = []
  const noCollide = (o: THREE.Object3D) => ((o.userData.noCollide = true), o)

  // (a working lab, lit: lighter, satin metals — at 0.85 metalness with no light of its own they read black)
  const metal = keepM(new THREE.MeshStandardMaterial({ color: 0x3a4246, roughness: 0.38, metalness: 0.55 }))
  const metalLight = keepM(new THREE.MeshStandardMaterial({ color: 0x8c959a, roughness: 0.32, metalness: 0.6 }))
  const glow = keepM(new THREE.MeshBasicMaterial({ color: AG.clone().multiplyScalar(1.1), toneMapped: false }))
  // The lab's own light: cool white panels and strips (bright enough to bloom).
  const labLight = keepM(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.05, 1.12).multiplyScalar(1.7), toneMapped: false }))
  const cyan = keepM(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.95, 1.4), toneMapped: false }))

  // ── The deck: a grid laid on the floor across the hall, its seams glowing ──
  {
    const NA = 60,
      NX = 40
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = []
    for (let a = 0; a <= NA; a++) {
      const i = i0 + ((i1 - i0) * a) / NA
      const f = frame(i)
      const W = f.w - 2.2
      for (let b = 0; b <= NX; b++) {
        const x = -W + (2 * W * b) / NX
        const g = place(i, x)
        const p = g.p.clone().addScaledVector(g.up, 0.06)
        pos.push(p.x, p.y, p.z)
        uv.push(x, a * ((i1 - i0) / NA) * 13) // (metres across, roughly metres along)
      }
    }
    for (let a = 0; a < NA; a++)
      for (let b = 0; b < NX; b++) {
        const k = a * (NX + 1) + b
        idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2)
      }
    const g = keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    // (normals up: flip the winding if they came out down)
    const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal as THREE.BufferAttribute, 0)
    if (n0.dot(frame(i0).up) < 0) {
      g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]]))
      g.computeVertexNormals()
    }
    const deckMat = keepM(new THREE.MeshStandardMaterial({ color: 0x55606a, roughness: 0.5, metalness: 0.15 }))
    deckMat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vDeck;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = uv;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vDeck; uniform float uT;\n' + NOISE_GLSL)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
vec2 cell = floor(vDeck / vec2(2.4, 1.6));
diffuseColor.rgb *= 0.75 + 0.35 * hash12(cell) + 0.15 * vnoise2(vDeck * 3.0);`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
vec2 f = fract(vDeck / vec2(2.4, 1.6));
float seam = max(smoothstep(0.012, 0.0, min(f.x, 1.0 - f.x)), smoothstep(0.018, 0.0, min(f.y, 1.0 - f.y)));
// Light running along the seams toward the dais, now and then.
float run = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vDeck.y * 0.8 - uT * 1.6), 6.0);
totalEmissiveRadiance += ${agv} * seam * run * 0.32;`,
        )
    }
    deckMat.customProgramCacheKey = () => 'hall-deck'
    const deck = new THREE.Mesh(g, deckMat)
    deck.receiveShadow = true
    root.add(noCollide(deck))
  }

  // ── Ribs over the vault, each with a strip of light ──
  for (let i = i0 + 0.15; i <= i1 - 0.1; i += 0.32) {
    const f = frame(i)
    const pts: THREE.Vector3[] = [],
      inner: THREE.Vector3[] = []
    for (let k = 0; k <= 32; k++) {
      const th = (k / 32) * Math.PI
      const sn = Math.sin(th)
      const arch = (s: number) =>
        f.p
          .clone()
          .addScaledVector(f.side, f.w * s * Math.cos(th))
          .addScaledVector(f.up, f.h * s * Math.pow(sn, 0.75))
      pts.push(arch(0.9))
      inner.push(arch(0.875))
    }
    const rib = new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.26, 8)), metal)
    rib.castShadow = true
    root.add(noCollide(rib))
    const strip = new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(inner), 96, 0.05, 5)), labLight)
    root.add(noCollide(strip))
    // (its feet stand in from the wall: solid, up to a rover's height)
    for (const sgn of [-1, 1]) {
      const g = place(i, sgn * f.w * 0.9)
      solids.push({ p: g.p.clone(), up: g.up.clone(), r: 0.34, h: 3.2 })
    }
  }

  // ── The dais (the hologram stands on it: caveEvidence.ts) ──
  const dp = place(dais.i, dais.across)
  const dq = basis(dp)
  {
    const g = new THREE.Group()
    g.position.copy(dp.p)
    g.quaternion.copy(dq)
    for (const [r, y, hh] of [
      [3.4, 0.15, 0.3],
      [2.6, 0.42, 0.26],
    ]) {
      const step = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r + 0.15, hh, 64)), metal)
      step.position.y = y
      step.castShadow = step.receiveShadow = true
      g.add(step)
      const edge = new THREE.Mesh(keep(new THREE.TorusGeometry(r + 0.02, 0.03, 6, 96)), glow)
      edge.rotation.x = Math.PI / 2
      edge.position.y = y + hh / 2
      g.add(noCollide(edge))
    }
    root.add(g)
  }

  // ── Consoles round the dais: a slanted top, a screen of glyphs and Earth's data ──
  const screenMat = keepM(
    new THREE.ShaderMaterial({
      uniforms: { uT },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv;
  // Columns of glyphs scrolling up; a graph of a wave (Earth's day, its tides) across the lower half;
  // a small disc of Earth turning in the corner.
  vec2 g = vec2(floor(p.x * 18.0), floor(p.y * 10.0 + uT * 0.6 * (0.5 + hash12(vec2(floor(p.x * 18.0), 3.0)))));
  vec2 f = fract(vec2(p.x * 18.0, p.y * 10.0 + uT * 0.6 * (0.5 + hash12(vec2(floor(p.x * 18.0), 3.0)))));
  float glyph = step(0.55, hash12(g)) * step(0.2, f.x) * step(f.x, 0.8) * step(0.25, f.y) * step(f.y, 0.75) * (step(0.5, hash12(g + floor(f * 3.0))));
  float wave = smoothstep(0.012, 0.0, abs(p.y - 0.3 - 0.12 * sin(p.x * 18.0 + uT) * sin(p.x * 5.0 - uT * 0.4)));
  vec2 c = (p - vec2(0.82, 0.72)) * vec2(1.6, 1.0);
  float earth = smoothstep(0.13, 0.12, length(c)) * (0.4 + 0.6 * step(0.5, vnoise2(c * 20.0 + vec2(uT * 0.4, 0.0))));
  float frame = max(smoothstep(0.02, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.03, 0.0, min(p.y, 1.0 - p.y)));
  float k = glyph * (p.y > 0.45 ? 0.9 : 0.25) + wave + earth * 0.8 + frame * 0.6;
  gl_FragColor = vec4(${agv} * (glyph * (p.y > 0.45 ? 0.9 : 0.25) + earth * 0.8) * 0.75 + vec3(0.25, 0.95, 1.4) * (wave + frame * 0.6) * 0.7 + vec3(0.02, 0.05, 0.06), 1.0);
}`,
      toneMapped: false,
    }),
  )
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3
    const pl = place(dais.i, dais.across)
    const pos = pl.p
      .clone()
      .addScaledVector(pl.side, Math.cos(a) * 5.4)
      .addScaledVector(pl.along, Math.sin(a) * 5.4)
    const c = new THREE.Group()
    c.position.copy(pos)
    // Facing the dais.
    const toward = pl.p.clone().sub(pos)
    toward.addScaledVector(pl.up, -toward.dot(pl.up)).normalize()
    const right = new THREE.Vector3().crossVectors(toward, pl.up)
    c.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, pl.up, toward.clone().negate()))
    const ped = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.28, 0.42, 1.0, 6)), metal)
    ped.position.y = 0.5
    ped.castShadow = true
    c.add(ped)
    const top = new THREE.Mesh(keep(new THREE.BoxGeometry(1.25, 0.08, 0.8)), metalLight)
    top.position.set(0, 1.08, 0.05)
    top.rotation.x = -0.55
    top.castShadow = true
    c.add(top)
    const scr = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.1, 0.66)), screenMat)
    scr.position.set(0, 1.13, 0.07)
    scr.rotation.x = -0.55 - Math.PI / 2
    c.add(noCollide(scr))
    root.add(c)
  }

  // ── Specimen tubes along the walls, something of ours floating in each ──
  const glassMat = keepM(
    new THREE.MeshStandardMaterial({ color: 0x9fd8c0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false }),
  )
  const liquidMat = keepM(
    new THREE.ShaderMaterial({
      uniforms: { uT },
      vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vV;
${NOISE_GLSL}
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5);
  float bub = smoothstep(0.82, 0.9, vnoise3(vec3(vP.x * 9.0, vP.y * 5.0 - uT * 1.2, vP.z * 9.0)));
  float k = 0.12 + 0.25 * rim + bub * 0.5 + 0.05 * sin(vP.y * 4.0 - uT * 2.0);
  gl_FragColor = vec4(mix(vec3(0.1, 0.55, 0.42), ${agv}, 0.35) * k, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  )
  const foil = keepM(new THREE.MeshStandardMaterial({ color: 0x9a7a2c, roughness: 0.45, metalness: 0.85 }))
  const white = keepM(new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.6, metalness: 0.0 }))
  const visor = keepM(new THREE.MeshStandardMaterial({ color: 0x7a5a10, roughness: 0.08, metalness: 1.0 }))
  const rockM = keepM(new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 0.95 }))
  const flagM = keepM(new THREE.MeshStandardMaterial({ color: 0xb8342c, roughness: 0.8, side: THREE.DoubleSide }))
  const specimens: (() => THREE.Object3D)[] = [
    () => {
      // A satellite: a gold box, two panels.
      const s = new THREE.Group()
      s.add(new THREE.Mesh(keep(new THREE.BoxGeometry(0.42, 0.42, 0.42)), foil))
      for (const x of [-1, 1]) {
        const p = new THREE.Mesh(keep(new THREE.BoxGeometry(0.62, 0.02, 0.3)), metalLight)
        p.position.x = x * 0.53
        s.add(p)
      }
      return s
    },
    () => {
      // A helmet, its gold visor down.
      const s = new THREE.Group()
      s.add(new THREE.Mesh(keep(new THREE.SphereGeometry(0.28, 32, 24)), white))
      const v = new THREE.Mesh(keep(new THREE.SphereGeometry(0.29, 32, 24, -0.9, 1.8, 0.7, 1.2)), visor)
      s.add(v)
      return s
    },
    () => {
      // A glove: a palm and four fingers, a thumb.
      const s = new THREE.Group()
      s.add(new THREE.Mesh(keep(new THREE.BoxGeometry(0.2, 0.26, 0.09)), white))
      for (let k = 0; k < 4; k++) {
        const f = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.03, 0.14, 4, 8)), white)
        f.position.set(-0.075 + k * 0.05, 0.22, 0)
        s.add(f)
      }
      const th = new THREE.Mesh(keep(new THREE.CapsuleGeometry(0.032, 0.1, 4, 8)), white)
      th.position.set(0.13, 0.03, 0)
      th.rotation.z = -0.9
      s.add(th)
      return s
    },
    () => {
      // A rock from Earth: granite-pink, unlike anything here.
      const g = keep(new THREE.IcosahedronGeometry(0.3, 2))
      const pa = g.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < pa.count; k++)
        pa.setXYZ(k, pa.getX(k) * (0.8 + 0.4 * Math.abs(Math.sin(k * 1.7))), pa.getY(k) * 0.8, pa.getZ(k) * (0.85 + 0.3 * Math.abs(Math.cos(k))))
      g.computeVertexNormals()
      const m = new THREE.Mesh(g, rockM)
      return m
    },
    () => {
      // A scrap of a flag on a broken pole.
      const s = new THREE.Group()
      const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6)), metalLight)
      s.add(pole)
      const flag = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.42, 0.26, 6, 3)), flagM)
      flag.position.set(0.22, 0.28, 0)
      s.add(flag)
      return s
    },
    () => {
      // A camera, its lens cracked.
      const s = new THREE.Group()
      s.add(new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.2, 0.18)), metalLight))
      const lens = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 20)), metal)
      lens.rotation.x = Math.PI / 2
      lens.position.z = 0.16
      s.add(lens)
      return s
    },
  ]
  const tubes: { item: THREE.Object3D; base: number; ph: number }[] = []
  let n = 0
  for (const sideSign of [-1, 1])
    for (const t of [0.22, 0.5, 0.78]) {
      const i = i0 + (i1 - i0) * t
      const f = frame(i)
      const g = place(i, sideSign * (f.w - 3.6))
      const tube = new THREE.Group()
      tube.position.copy(g.p)
      tube.quaternion.copy(basis(g))
      const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.0, 1.1, 0.45, 40)), metal)
      base.position.y = 0.22
      base.castShadow = true
      tube.add(base)
      const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.05, 0.95, 0.35, 40)), metal)
      cap.position.y = 3.82
      tube.add(cap)
      for (const r of [0.06, 3.62]) {
        const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.9, 0.04, 6, 64)), glow)
        ring.rotation.x = Math.PI / 2
        ring.position.y = 0.45 + r * 0.95
        tube.add(noCollide(ring))
      }
      const liquid = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.82, 0.82, 3.15, 40, 1, true)), liquidMat)
      liquid.position.y = 2.05
      tube.add(liquid)
      const glass = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.88, 0.88, 3.2, 48, 1, true)), glassMat)
      glass.position.y = 2.05
      tube.add(glass)
      const item = specimens[n++ % specimens.length]()
      item.position.y = 2.1
      tube.add(noCollide(item))
      tubes.push({ item, base: 2.1, ph: n * 1.3 })
      root.add(tube)
      // (glass is see-through, so not fitted automatically: a cylinder collider for each)
      solids.push({ p: g.p.clone(), up: g.up.clone(), r: 1.05, h: 4.0 })
    }
  updates.push((t) => {
    for (const s of tubes) {
      s.item.position.y = s.base + 0.18 * Math.sin(t * 0.5 + s.ph)
      s.item.rotation.set(0.3 * Math.sin(t * 0.21 + s.ph), t * 0.15 + s.ph, 0.25 * Math.sin(t * 0.17 + s.ph))
    }
  })

  // ── The observation instrument: a telescope on a fork mount, aimed up through the rock at Earth ──
  {
    const i = i0 + (i1 - i0) * 0.62
    const f = frame(i)
    const g = place(i, f.w * 0.38)
    const scope = new THREE.Group()
    scope.position.copy(g.p)
    scope.quaternion.copy(basis(g))
    const pier = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.9, 1.3, 1.4, 32)), metal)
    pier.position.y = 0.7
    pier.castShadow = true
    scope.add(pier)
    const turn = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 48)), metalLight)
    turn.position.y = 1.55
    scope.add(turn)
    for (const x of [-1, 1]) {
      const arm = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 2.8, 0.7)), metal)
      arm.position.set(x * 1.15, 2.95, 0)
      arm.castShadow = true
      scope.add(arm)
    }
    const tubeG = new THREE.Group()
    tubeG.position.y = 3.9
    tubeG.rotation.set(-0.95, 0.4, 0) // (up and over, toward where Earth stands)
    const body = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.85, 0.95, 6.2, 48, 1, true)), metal)
    body.position.y = 1.2
    body.material.side = THREE.DoubleSide
    tubeG.add(body) // (solid: its lower end hangs at a rover's height)
    for (const y of [-1.6, 0.2, 2.2, 4.2]) {
      const band = new THREE.Mesh(keep(new THREE.TorusGeometry(0.93, 0.07, 8, 64)), y === 4.2 ? glow : metalLight)
      band.rotation.x = Math.PI / 2
      band.position.y = y
      tubeG.add(noCollide(band))
    }
    const lens = new THREE.Mesh(keep(new THREE.CircleGeometry(0.8, 48)), glow)
    lens.rotation.x = -Math.PI / 2
    lens.position.y = 4.25
    tubeG.add(noCollide(lens))
    // A faint beam from it up into the rock.
    const beam = new THREE.Mesh(
      keep(new THREE.CylinderGeometry(0.75, 1.6, 9, 32, 1, true).translate(0, 4.5 + 4.25, 0)),
      keepM(
        new THREE.ShaderMaterial({
          uniforms: { uT },
          vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main() { vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
          fragmentShader: `uniform float uT; varying float vY; varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); float f = 1.0 - clamp((vY - 4.25) / 9.0, 0.0, 1.0); gl_FragColor = vec4(${agv} * c * f * (0.05 + 0.02 * sin(uT * 2.0)), 1.0); }`,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      ),
    )
    tubeG.add(noCollide(beam))
    scope.add(tubeG)
    root.add(scope)
    updates.push((t) => {
      tubeG.rotation.y = 0.4 + 0.04 * Math.sin(t * 0.07) // (tracking, slowly)
    })
  }

  // ── Cables across the deck, from the consoles out to the walls ──
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2
    const from = place(dais.i, dais.across)
    const fr = frame(dais.i)
    const pts: THREE.Vector3[] = []
    for (let s = 0; s <= 8; s++) {
      const u = s / 8
      const r = 3.6 + u * 14
      const g = place(dais.i + Math.sin(a) * r * 0.06 * u, dais.across + Math.cos(a) * r)
      if (Math.abs(dais.across + Math.cos(a) * r) > fr.w - 1.5) break
      pts.push(g.p.clone().addScaledVector(g.up, 0.12 + 0.03 * Math.sin(s * 2.1 + k)))
    }
    void from
    if (pts.length < 3) continue
    const c = new THREE.Mesh(keep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.06, 6)), metal)
    root.add(noCollide(c))
  }

  // ── Holo panels hanging round the hologram ──
  const panelMat = keepM(
    new THREE.ShaderMaterial({
      uniforms: { uT },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  vec2 p = vUv;
  float frame = max(smoothstep(0.015, 0.0, min(p.x, 1.0 - p.x)), smoothstep(0.02, 0.0, min(p.y, 1.0 - p.y)));
  float rows = step(0.6, hash12(vec2(floor(p.y * 22.0 - uT * 2.0), floor(p.x * 6.0)))) * step(0.15, fract(p.y * 22.0 - uT * 2.0));
  float bars = step(p.y, 0.15 + 0.3 * vnoise2(vec2(floor(p.x * 24.0), uT * 0.7))) * step(fract(p.x * 24.0), 0.7) * step(p.y, 0.45);
  float k = frame * 0.8 + rows * 0.25 * step(0.5, p.y) + bars * 0.4;
  gl_FragColor = vec4(mix(${agv}, vec3(0.25, 0.95, 1.4), step(0.5, p.y)) * k * 0.6, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  )
  const panels: { m: THREE.Mesh; a: number; y: number }[] = []
  for (let k = 0; k < 5; k++) {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.2, 1.3)), panelMat)
    root.add(noCollide(m))
    panels.push({ m, a: (k / 5) * Math.PI * 2, y: 3.2 + (k % 2) * 1.3 })
  }
  updates.push((t) => {
    for (const p of panels) {
      const a = p.a + t * 0.05
      p.m.position
        .copy(dp.p)
        .addScaledVector(dp.side, Math.cos(a) * 3.9)
        .addScaledVector(dp.along, Math.sin(a) * 3.9)
        .addScaledVector(dp.up, p.y + 0.15 * Math.sin(t * 0.4 + p.a))
      // Facing out from the hologram.
      const out = p.m.position.clone().sub(dp.p)
      out.addScaledVector(dp.up, -out.dot(dp.up)).normalize()
      const right = new THREE.Vector3().crossVectors(dp.up, out)
      p.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, dp.up, out))
    }
  })

  // ── Walkway lights: from the hall's entrance across the deck toward the end ──
  for (let i = i0 + 0.1; i < i1 - 0.15; i += 0.09)
    for (const s of [-1, 1]) {
      const g = place(i, s * 2.4)
      const l = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.03, 0.12)), cyan)
      l.position.copy(g.p).addScaledVector(g.up, 0.09)
      l.quaternion.copy(basis(g))
      root.add(noCollide(l))
    }

  // ── Ceiling light panels: three rows down the vault, between the ribs (a lab, lit as one) ──
  for (let i = i0 + 0.31; i <= i1 - 0.2; i += 0.32) {
    const f = frame(i)
    for (const s of [-0.42, 0, 0.42]) {
      const th = Math.acos(s / 0.86) // where on the arch a point s·w across sits
      const p = f.p
        .clone()
        .addScaledVector(f.side, f.w * 0.84 * Math.cos(th))
        .addScaledVector(f.up, f.h * 0.84 * Math.pow(Math.sin(th), 0.75) - 0.15)
      const panel = new THREE.Mesh(keep(new THREE.BoxGeometry(2.6, 0.06, 0.7)), labLight)
      panel.position.copy(p)
      panel.quaternion.copy(basis(f))
      panel.rotateZ(Math.atan2(-Math.cos(th) * 0.9, 1) * 0.6) // (tilted with the vault)
      root.add(noCollide(panel))
      const housing = new THREE.Mesh(keep(new THREE.BoxGeometry(2.8, 0.12, 0.9)), metal)
      housing.position.copy(p).addScaledVector(f.up, 0.08)
      housing.quaternion.copy(panel.quaternion)
      root.add(noCollide(housing))
    }
  }

  // ── Where the crew works (Cave.tsx stands one of them at each): five at the consoles round the hologram,
  // two at specimen tubes, one at the telescope's pier. Each: the floor point, facing, and what they do. ──
  const workstations: { p: THREE.Vector3; q: THREE.Quaternion; up: THREE.Vector3; task: 'console' | 'inspect' | 'scope' }[] = []
  const stand = (p: THREE.Vector3, up: THREE.Vector3, toward: THREE.Vector3, task: 'console' | 'inspect' | 'scope') => {
    const fwd = toward.clone().sub(p)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    const x = new THREE.Vector3().crossVectors(up, fwd)
    workstations.push({ p: p.clone(), up: up.clone(), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, fwd)), task })
    solids.push({ p: p.clone(), up: up.clone(), r: 0.4, h: 2.6 })
  }
  for (const k of [0, 1, 3, 4, 6]) {
    const a = (k / 7) * Math.PI * 2 + 0.3
    const pl = place(dais.i, dais.across)
    const p = pl.p
      .clone()
      .addScaledVector(pl.side, Math.cos(a) * 6.35)
      .addScaledVector(pl.along, Math.sin(a) * 6.35)
    stand(p, pl.up, pl.p, 'console')
  }
  for (const [sideSign, t] of [
    [-1, 0.5],
    [1, 0.22],
  ]) {
    const i = i0 + (i1 - i0) * t
    const f = frame(i)
    const tubeAt = place(i, sideSign * (f.w - 3.6))
    const g = place(i + 0.06, sideSign * (f.w - 3.6) - sideSign * 1.9)
    stand(g.p, g.up, tubeAt.p, 'inspect')
  }
  {
    const i = i0 + (i1 - i0) * 0.62
    const f = frame(i)
    const pier = place(i, f.w * 0.38)
    const g = place(i - 0.1, f.w * 0.38 - 1.2)
    stand(g.p, g.up, pier.p, 'scope')
  }

  // (No light of its own: every material in the whole scene pays for every light, even one under the far
  // side of the moon — a play-test lost half its frame rate to it. The hall glows; the headlamp does the rest.)

  return {
    root,
    solids,
    workstations,
    dais: { p: dp.p.clone().addScaledVector(dp.up, 0.55), up: dp.up.clone(), along: dp.along.clone(), side: dp.side.clone() },
    update(t: number) {
      uT.value = t
      for (const u of updates) u(t)
    },
    dispose() {
      for (const g of geos) g.dispose()
      for (const m of mats) m.dispose()
    },
  }
}
