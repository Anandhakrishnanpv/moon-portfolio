import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, PLANET_R } from './planet'
import { heightAtDir } from '../terrain/heightfield'
import { dirOfLocal, PAD, TUBE } from './cavePlace'
import { ALIEN_GLOW, cinema } from './cinema'
import { skyFrame } from './skyFrame'
import { MOTHERSHIP_DIR } from '../sky/Mothership'
import type { RoverPose } from '../rover/pose'

/**
 * The visitor: a small ship that leaves the mothership, crosses the sky over the player and sets down on
 * the far side of the moon beside the hidden crater (world/cavePlace.ts). When it has landed, footprints
 * appear one by one from its ramp to the cave — something unseen, walking in.
 *
 * Its design (original): a manta — a flattened, bone-pale lifting body that swells into crescent wings
 * swept back and down, a dark glass blister forward, a spine fin, two engine pods slung under the wing
 * roots and four belly lift jets. Bone and graphite with no markings; its only colour the alien
 * chartreuse of its engines and running lights (world/cinema.ts).
 *
 * Timeline: launched DELAY s into the game (or `__alien.launch()`), ~30 s in flight, a hover, a 9 s
 * descent on its belly jets with legs out and dust blown flat, then the walk.
 */
const DELAY = 50
const FLIGHT = 30
const HOVER = 3
const DESCENT = 9
const HOVER_H = 38

type Kind = 'hull' | 'dark' | 'glass' | 'glow'
/** Mirror a (non-indexed) geometry in x, keeping its triangles facing out. */
function flipX(g: THREE.BufferGeometry) {
  g.scale(-1, 1, 1)
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const arr = a.array as Float32Array,
      n = a.itemSize
    for (let i = 0; i < a.count; i += 3)
      for (let c = 0; c < n; c++) {
        const t = arr[(i + 1) * n + c]
        arr[(i + 1) * n + c] = arr[(i + 2) * n + c]
        arr[(i + 2) * n + c] = t
      }
  }
}
function buildShip() {
  const parts: Record<Kind, THREE.BufferGeometry[]> = { hull: [], dark: [], glass: [], glow: [] }
  const add = (k: Kind, g: THREE.BufferGeometry, m?: THREE.Matrix4) => {
    let geo = g.index ? g.toNonIndexed() : g
    if (geo === g) geo = g.clone()
    g.dispose()
    geo.deleteAttribute('uv')
    if (m) geo.applyMatrix4(m)
    parts[k].push(geo)
  }
  const M = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) =>
    new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))

  // The body: a lathe along z (nose +z), flattened; a teardrop, blunt nose, long taper aft.
  const prof: THREE.Vector2[] = []
  for (let i = 0; i <= 48; i++) {
    const t = i / 48
    prof.push(new THREE.Vector2(Math.pow(Math.sin(Math.PI * Math.pow(1 - t, 0.62)), 0.75) * 1.7 + 0.001, (t - 0.5) * 13)) // (fattest forward, long taper aft)
  }
  const body = new THREE.LatheGeometry(prof, 96)
  body.rotateX(Math.PI / 2) // (y → z: the nose at +z… lathe y runs aft→fore)
  add('hull', body, M([0, 0, 0], [0, 0, 0], [1.35, 0.62, 1]))
  // The canopy: a dark glass blister on the nose's back.
  add('glass', new THREE.SphereGeometry(1.1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M([0, 0.55, 3.0], [0, 0, 0], [0.9, 0.55, 1.7]))
  // The wings: crescents, swept back, swelling from the body and turning down at the tips.
  const wingShape = new THREE.Shape()
  wingShape.moveTo(0, 2.5)
  wingShape.bezierCurveTo(3.5, 1.2, 6.5, -1.5, 7.6, -5.4)
  wingShape.bezierCurveTo(6.4, -4.4, 5.0, -4.1, 3.6, -4.6)
  wingShape.bezierCurveTo(2.4, -3.6, 1.2, -3.6, 0, -4.2)
  wingShape.lineTo(0, 2.5)
  for (const s of [-1, 1]) {
    const w = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.16,
      bevelSegments: 4,
      curveSegments: 40,
    })
    // (the shape's x out along the span, its y along z; laid flat, mirrored, a little anhedral)
    w.rotateX(Math.PI / 2)
    if (s < 0) flipX(w)
    add('hull', w, M([s * 0.8, -0.15, 0], [0, 0, s * -0.16]))
    // Wingtip: a downturned blade, and a running light on it.
    add('dark', new THREE.BoxGeometry(0.16, 1.3, 1.6), M([s * 8.0, -1.65, -5.0], [0.25, 0, s * 0.3]))
    add('glow', new THREE.SphereGeometry(0.12, 12, 8), M([s * 8.2, -1.0, -4.3]))
    // Engine pods under the wing roots: capsules, an intake ring forward, the exhaust aft.
    add('dark', new THREE.CapsuleGeometry(0.62, 3.2, 8, 32), M([s * 2.35, -0.75, -1.8], [Math.PI / 2, 0, 0]))
    add('hull', new THREE.TorusGeometry(0.6, 0.12, 10, 32), M([s * 2.35, -0.75, 0.15]))
    add('glow', new THREE.CircleGeometry(0.45, 24), M([s * 2.35, -0.75, -3.95], [0, Math.PI, 0]))
  }
  // The spine fin, swept.
  const fin = new THREE.Shape()
  fin.moveTo(0, 0)
  fin.bezierCurveTo(0.6, 1.2, 1.8, 2.2, 3.4, 2.5)
  fin.lineTo(2.6, 0)
  fin.lineTo(0, 0)
  const finG = new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 20 })
  finG.rotateY(Math.PI / 2) // (its tip aft)
  add('hull', finG, M([0.06, 0.7, -1.0]))
  // Belly: the lift jets' grilles (glowing when they fire) and a ramp hatch outline aft.
  for (const [x, z] of [
    [-1.1, 2.2],
    [1.1, 2.2],
    [-1.3, -2.6],
    [1.3, -2.6],
  ])
    add('glow', new THREE.CircleGeometry(0.38, 20), M([x, -1.02, z], [Math.PI / 2, 0, 0]))
  add('dark', new THREE.BoxGeometry(1.6, 0.06, 2.6), M([0, -1.0, -4.4]))
  // Seams: dark rings round the body.
  for (const z of [-3, 0.5, 3.8]) add('dark', new THREE.TorusGeometry(1, 0.035, 6, 64), M([0, 0, z], [0, 0, 0], [1.35 * 1.6, 0.62 * 1.6, 1]))

  const out: Partial<Record<Kind, THREE.BufferGeometry>> = {}
  for (const k of Object.keys(parts) as Kind[]) {
    for (const g of parts[k]) for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
    out[k] = mergeGeometries(parts[k])!
    for (const g of parts[k]) g.dispose()
  }
  return out
}
/** A landing leg (its hip at the origin, extending down -y when deployed). */
function buildLeg() {
  const a = new THREE.CylinderGeometry(0.09, 0.12, 1.5, 12).translate(0, -0.75, 0)
  const pad = new THREE.CylinderGeometry(0.34, 0.4, 0.1, 20).translate(0, -1.55, 0)
  const g = mergeGeometries([a.toNonIndexed(), pad.toNonIndexed()])!
  a.dispose()
  pad.dispose()
  return g
}

/** The footprints: three-toed and narrow, one stride apart, from the ramp to the cave and in. */
function footprintPath(rampFoot: { e: number; s: number }) {
  const pts: [number, number][] = [[rampFoot.e, rampFoot.s]]
  // To the cutting's top, then down it and into the passage, to the chamber.
  for (let i = TUBE.length - 1; i >= 3; i--) pts.push([TUBE[i][0], TUBE[i][1]])
  const steps: { e: number; s: number; yaw: number; side: number }[] = []
  let side = 1
  for (let k = 0; k < pts.length - 1; k++) {
    const [e0, s0] = pts[k],
      [e1, s1] = pts[k + 1]
    const L = Math.hypot(e1 - e0, s1 - s0)
    const ue = (e1 - e0) / L,
      us = (s1 - s0) / L
    for (let d = k === 0 ? 0 : 0.95 - (L % 0.95); d < L; d += 0.95) {
      // (a wandering line: the walker isn't a robot)
      const wob = Math.sin((steps.length + 3) * 0.37) * 0.25
      steps.push({ e: e0 + ue * d + -us * (side * 0.17 + wob), s: s0 + us * d + ue * (side * 0.17 + wob), yaw: Math.atan2(us, ue), side })
      side = -side
    }
  }
  return steps
}

/**
 * The hull: pale bone gone grey with age, satin, its plates parted by fine seams; through it run faint
 * veins of the alien light, pulsing slowly (the ship is not a machine as we make them).
 */
function alienHull() {
  const m = new THREE.MeshStandardMaterial({ color: 0xa8a294, roughness: 0.42, metalness: 0.4 })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uVeinT = veinT
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP; uniform float uVeinT;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float seamZ = smoothstep(0.035, 0.0, abs(fract(vSP.z * 0.55) - 0.5) - 0.465);
float seamX = smoothstep(0.035, 0.0, abs(fract(vSP.x * 0.42 + 0.25) - 0.5) - 0.468) * step(1.4, abs(vSP.x));
diffuseColor.rgb *= 1.0 - 0.55 * max(seamZ, seamX);
diffuseColor.rgb *= 0.86 + 0.14 * sin(vSP.x * 1.7 + vSP.z * 0.9) * sin(vSP.z * 2.3);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
float vein = smoothstep(0.975, 1.0, sin(vSP.x * 2.6 + sin(vSP.z * 1.3) * 2.2 + sin(vSP.z * 3.7) * 0.6)) * step(1.2, abs(vSP.x));
totalEmissiveRadiance += ALIEN_RGB * vein * (0.25 + 0.2 * sin(uVeinT * 1.1 - vSP.z * 0.8));`.replace(
          'ALIEN_RGB',
          `vec3(${ALIEN_GLOW.r.toFixed(3)}, ${ALIEN_GLOW.g.toFixed(3)}, ${ALIEN_GLOW.b.toFixed(3)})`,
        ),
      )
  }
  m.customProgramCacheKey = () => 'alien-hull'
  return m
}
const veinT = { value: 0 }

export function AlienShip({ pose }: { pose: React.RefObject<RoverPose> }) {
  const geo = useMemo(buildShip, [])
  const legGeo = useMemo(buildLeg, [])
  const mats = useMemo(
    () => ({
      hull: alienHull(),
      dark: new THREE.MeshStandardMaterial({ color: 0x1a2124, roughness: 0.45, metalness: 0.7 }),
      glass: new THREE.MeshStandardMaterial({
        color: 0x050708,
        roughness: 0.05,
        metalness: 0.9,
        emissive: new THREE.Color(0.25, 0.18, 0.06),
        emissiveIntensity: 0.6,
      }),
      glow: new THREE.MeshBasicMaterial({ color: ALIEN_GLOW.clone(), toneMapped: false }),
    }),
    [],
  )
  // The pad, and the ship's resting frame: up, nose toward the cave's cutting.
  const site = useMemo(() => {
    const [dx, dy, dz] = dirOfLocal(PAD.e, PAD.s)
    const up = new THREE.Vector3(dx, dy, dz)
    const ground = up
      .clone()
      .multiplyScalar(PLANET_R + heightAtDir(dx, dy, dz, 0.25))
      .add(CENTRE)
    const [cx, cy, cz] = dirOfLocal(TUBE[TUBE.length - 1][0], TUBE[TUBE.length - 1][1])
    const toCave = new THREE.Vector3(cx, cy, cz).sub(up)
    toCave.addScaledVector(up, -toCave.dot(up)).normalize()
    const right = new THREE.Vector3().crossVectors(up, toCave)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, toCave))
    // The ramp's foot: behind the ship (its hatch is aft), so the walk turns round it.
    const rampFoot = { e: PAD.e - 0, s: PAD.s }
    {
      const back = toCave.clone().multiplyScalar(-6.5)
      // (back to local e/s: the frame at the pad is near enough the crater's)
      const [de, ds] = [
        back.dot(new THREE.Vector3(...dirOfLocal(PAD.e + 1, PAD.s)).sub(up).normalize()),
        back.dot(new THREE.Vector3(...dirOfLocal(PAD.e, PAD.s + 1)).sub(up).normalize()),
      ]
      rampFoot.e += de
      rampFoot.s += ds
    }
    return { up, ground, q, rampFoot }
  }, [])
  // Footprints: an instanced decal, each laid on the ground; shown one by one.
  const prints = useMemo(() => {
    const steps = footprintPath(site.rampFoot)
    const g = new THREE.PlaneGeometry(0.34, 0.62)
    g.rotateX(-Math.PI / 2)
    const m = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: ALIEN_GLOW.clone() } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; varying vec2 vUv;
// Three long toes and a narrow heel; pressed dark into the dust, a faint glow in the deepest of it.
float blob(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return 1.0 - smoothstep(0.6, 1.0, dot(d, d)); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float heel = blob(p, vec2(0.0, -0.55), vec2(0.28, 0.36));
  float sole = blob(p, vec2(0.0, -0.05), vec2(0.34, 0.38));
  float t1 = blob(p, vec2(-0.42, 0.62), vec2(0.13, 0.34)), t2 = blob(p, vec2(0.0, 0.72), vec2(0.13, 0.36)), t3 = blob(p, vec2(0.42, 0.62), vec2(0.13, 0.34));
  float f = max(max(heel, sole), max(t1, max(t2, t3)));
  if (f < 0.02) discard;
  gl_FragColor = vec4(uCol * f * f * 0.22, f * 0.8);
}`,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      toneMapped: false,
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.InstancedMesh(g, m, steps.length)
    const q = new THREE.Quaternion(),
      M4 = new THREE.Matrix4()
    steps.forEach((st, i) => {
      const [dx, dy, dz] = dirOfLocal(st.e, st.s)
      const up = new THREE.Vector3(dx, dy, dz)
      const p = up
        .clone()
        .multiplyScalar(PLANET_R + heightAtDir(dx, dy, dz, 0.25) + 0.03)
        .add(CENTRE)
      // Heading in the local frame: the crater's east/south rotated about up.
      const east = new THREE.Vector3(...dirOfLocal(st.e + 1, st.s)).sub(up).normalize()
      const south = new THREE.Vector3(...dirOfLocal(st.e, st.s + 1)).sub(up).normalize()
      const fwd = east.multiplyScalar(Math.cos(st.yaw)).addScaledVector(south, Math.sin(st.yaw)).normalize()
      const right = new THREE.Vector3().crossVectors(fwd, up)
      q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()))
      M4.compose(p, q, new THREE.Vector3(st.side > 0 ? 1 : -1, 1, 1))
      mesh.setMatrixAt(i, M4)
    })
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.renderOrder = 3
    return { mesh, total: steps.length }
  }, [site])
  // Dust blown out at touchdown: points racing outward along the ground, fading.
  const dust = useMemo(() => {
    const N = 500
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    g.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(N), 1))
    const m = new THREE.ShaderMaterial({
      vertexShader: `attribute float aLife; varying float vL; void main() { vL = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aLife <= 0.0 ? 0.0 : (1.0 + 5.0 * (1.0 - aLife)) * 300.0 / -mv.z; }`,
      fragmentShader: `varying float vL; void main() { if (vL <= 0.0) discard; vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vec3(0.62, 0.6, 0.57), exp(-r * 2.5) * vL * 0.35); }`,
      transparent: true,
      depthWrite: false,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    return { p, vel: new Float32Array(N * 3), n: N, next: 0 }
  }, [])
  useEffect(
    () => () => {
      for (const g of Object.values(geo)) g?.dispose()
      legGeo.dispose()
      for (const m of Object.values(mats)) m.dispose()
      prints.mesh.geometry.dispose()
      ;(prints.mesh.material as THREE.Material).dispose()
      dust.p.geometry.dispose()
      ;(dust.p.material as THREE.Material).dispose()
    },
    [geo, legGeo, mats, prints, dust],
  )

  const ship = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const jets = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Mesh>(null)
  const [landed, setLanded] = useState(false)
  const st = useRef({
    t0: -1,
    path: null as null | { dirA: THREE.Vector3; radA: number; dirD: THREE.Vector3; radD: number; rot: THREE.Quaternion },
    landedAt: -1,
    launchAsked: false,
  })
  useEffect(() => {
    const w = window as unknown as { __alien?: unknown }
    w.__alien = {
      launch: () => void (st.current.launchAsked = true),
      land: () => void (st.current.t0 = -1e6),
      site,
      ship: () => ship.current,
      prints: () => prints.mesh.count,
    }
  }, [site, prints])
  const tmp = useMemo(
    () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3() }),
    [],
  )

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    veinT.value = t
    const s = st.current
    const P = pose.current
    const o = ship.current
    if (!o) return
    // Launch: DELAY s in (once the rover is in the world), or on request.
    if (s.t0 < -1e5 && !s.path) {
      // (`land()`: straight to the pad, no flight — for testing)
      s.path = { dirA: site.up, radA: 1, dirD: site.up, radD: 1, rot: new THREE.Quaternion() }
      s.t0 = t - FLIGHT - HOVER - DESCENT
    }
    if (!s.path && P.ready && (t > DELAY || s.launchAsked)) {
      // From the mothership, as the player sees it now: its direction in the sky over the rover.
      const mDir = tmp.a.copy(MOTHERSHIP_DIR).applyQuaternion(skyFrame.q).normalize()
      // Out of the mothership 900 m off, then round the moon (along a great circle, high over it) to above
      // the pad: never through the ground, wherever the player is.
      const start = P.position.clone().addScaledVector(mDir, 900).sub(CENTRE)
      const dirA = start.clone().normalize()
      const dirD = site.up.clone()
      s.path = { dirA, radA: start.length(), dirD, radD: site.ground.distanceTo(CENTRE) + HOVER_H, rot: new THREE.Quaternion().setFromUnitVectors(dirA, dirD) }
      s.t0 = t
    }
    if (!s.path) {
      o.scale.setScalar(1e-6)
      return
    }
    o.scale.setScalar(1)
    const e = t - s.t0
    const path = s.path
    let jet = 0
    let legOut = 0
    if (e < FLIGHT) {
      // Flight: a cubic Bézier, fast out of the mothership, slowing as it comes over the crater.
      // Flight: fast out of the mothership, slowing as it comes over the crater; high in the middle.
      const u = 1 - Math.pow(1 - e / FLIGHT, 2.2)
      const at = (u: number, out: THREE.Vector3) => {
        tmp.q.identity().slerp(path.rot, u)
        const r = path.radA + (path.radD - path.radA) * (u * u * (3 - 2 * u))
        return out
          .copy(path.dirA)
          .applyQuaternion(tmp.q)
          .multiplyScalar(Math.max(r, PLANET_R + 160 * Math.sin(Math.PI * u) + 30))
          .add(CENTRE)
      }
      at(u, o.position)
      at(Math.min(1, u + 0.004), tmp.b)
      const vel = tmp.b.sub(o.position)
      // Nose along the flight, its up the local up, banking into the turns.
      tmp.up.copy(o.position).sub(CENTRE).normalize()
      if (vel.lengthSq() > 1e-8) {
        vel.normalize()
        const right = tmp.a.crossVectors(tmp.up, vel).normalize()
        const up = new THREE.Vector3().crossVectors(vel, right)
        tmp.m.makeBasis(right, up, vel)
        const want = new THREE.Quaternion().setFromRotationMatrix(tmp.m)
        o.quaternion.slerp(want, 1 - Math.exp(-dt * 3))
      }
      jet = 0.25
    } else if (e < FLIGHT + HOVER + DESCENT) {
      // Hover, turn to face the cave, then down on the belly jets, legs out.
      const d = e - FLIGHT
      const u = d < HOVER ? 0 : (d - HOVER) / DESCENT
      const h = HOVER_H * (1 - (1 - Math.pow(1 - u, 2.4)))
      o.position.copy(site.ground).addScaledVector(site.up, h + 0.02 * Math.sin(t * 9) * (1 - u))
      o.quaternion.slerp(site.q, 1 - Math.exp(-dt * 1.2))
      jet = 0.6 + 0.4 * (1 - u)
      legOut = Math.min(1, d / (HOVER + DESCENT * 0.6))
      // Dust: once the jets are low enough to blow it, flung out along the ground.
      if (h < 14) {
        const pos = dust.p.geometry.attributes.position as THREE.BufferAttribute
        const life = dust.p.geometry.attributes.aLife as THREE.BufferAttribute
        const n = Math.round((1 - h / 14) * 10)
        for (let k = 0; k < n; k++) {
          const i = dust.next
          dust.next = (dust.next + 1) % dust.n
          const a = Math.random() * Math.PI * 2
          const right = tmp.a.set(1, 0, 0).applyQuaternion(site.q)
          const fwd = tmp.b.set(0, 0, 1).applyQuaternion(site.q)
          const dir = right.multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a))
          const p0 = site.ground
            .clone()
            .addScaledVector(dir, 1.5 + Math.random() * 2)
            .addScaledVector(site.up, 0.3)
          pos.setXYZ(i, p0.x, p0.y, p0.z)
          const sp = 6 + Math.random() * 10
          dust.vel.set([dir.x * sp + site.up.x * 1.2, dir.y * sp + site.up.y * 1.2, dir.z * sp + site.up.z * 1.2], i * 3)
          life.setX(i, 1)
        }
      }
      // The letterbox, if the player is near enough to watch.
      cinema.wants.landing = P.ready && P.position.distanceTo(site.ground) < 90 ? 1 : 0
    } else {
      // Landed.
      o.position.copy(site.ground)
      o.quaternion.copy(site.q)
      legOut = 1
      cinema.wants.landing = 0
      if (s.landedAt < 0) {
        s.landedAt = t
        setLanded(true)
      }
      // The walk: a print every 0.62 s, from the ramp to the cave.
      const n = Math.min(prints.total, Math.floor(Math.max(0, t - s.landedAt - 4) / 0.62))
      if (n !== prints.mesh.count) prints.mesh.count = n
    }
    // Jets and lights.
    if (jets.current) jets.current.scale.setScalar(jet > 0.01 ? 1 : 1e-6)
    if (beam.current) {
      beam.current.scale.setScalar(e > FLIGHT - 4 && e < FLIGHT + HOVER + DESCENT ? 1 : 1e-6)
      ;(beam.current.material as THREE.ShaderMaterial).uniforms.uK.value = jet
    }
    mats.glow.color.copy(ALIEN_GLOW).multiplyScalar((0.6 + jet) * (s.landedAt > 0 ? 0.55 + 0.25 * Math.sin(t * 0.9) : 1))
    legs.current.forEach((l) => l && (l.scale.y = Math.max(0.05, legOut)))
    // Dust motion.
    const pos = dust.p.geometry.attributes.position as THREE.BufferAttribute
    const life = dust.p.geometry.attributes.aLife as THREE.BufferAttribute
    let any = false
    for (let i = 0; i < dust.n; i++) {
      const L = life.getX(i)
      if (L <= 0) continue
      any = true
      pos.setXYZ(i, pos.getX(i) + dust.vel[i * 3] * dt, pos.getY(i) + dust.vel[i * 3 + 1] * dt, pos.getZ(i) + dust.vel[i * 3 + 2] * dt)
      dust.vel[i * 3] *= 1 - dt * 0.6
      dust.vel[i * 3 + 1] *= 1 - dt * 0.6
      dust.vel[i * 3 + 2] *= 1 - dt * 0.6
      life.setX(i, Math.max(0, L - dt * 0.45))
    }
    if (any) {
      pos.needsUpdate = true
      life.needsUpdate = true
    }
  })

  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 }, uCol: { value: ALIEN_GLOW.clone() } },
        vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = -position.y / 40.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; uniform vec3 uCol; varying float vL; varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(uCol * c * (1.0 - vL) * 0.12 * uK, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  )
  const beamGeo = useMemo(() => new THREE.ConeGeometry(7, 40, 32, 1, true).translate(0, -20, 0), [])
  useEffect(() => () => (beamMat.dispose(), beamGeo.dispose()), [beamMat, beamGeo])

  const LEGS: [number, number, number][] = [
    [0, -0.6, 3.6],
    [-2.4, -0.7, -2.6],
    [2.4, -0.7, -2.6],
  ]
  return (
    <>
      <group ref={ship} scale={1e-6}>
        {/* (lifted so the legs' pads, fully out, stand on the ground) */}
        <group position={[0, 2.25, 0]}>
          <mesh geometry={geo.hull} material={mats.hull} castShadow receiveShadow />
          <mesh geometry={geo.dark} material={mats.dark} castShadow receiveShadow />
          <mesh geometry={geo.glass} material={mats.glass} />
          <mesh geometry={geo.glow} material={mats.glow} />
          {LEGS.map((p, i) => (
            <group key={i} ref={(o) => void (legs.current[i] = o)} position={p}>
              <mesh geometry={legGeo} material={mats.dark} castShadow />
            </group>
          ))}
          <group ref={jets}>
            {/* Lift jets: soft cones of light under the belly. */}
            {[
              [-1.1, 2.2],
              [1.1, 2.2],
              [-1.3, -2.6],
              [1.3, -2.6],
            ].map(([x, z], i) => (
              <mesh key={i} position={[x, -2.0, z]} material={beamMat}>
                <coneGeometry args={[0.7, 2.0, 16, 1, true]} />
              </mesh>
            ))}
          </group>
          <mesh ref={beam} geometry={beamGeo} material={beamMat} position={[0, -1.1, 0]} />
        </group>
      </group>
      <primitive object={prints.mesh} />
      <primitive object={dust.p} />
      {landed && (
        <RigidBody type="fixed" colliders={false} position={site.ground.toArray()} quaternion={site.q.toArray() as [number, number, number, number]}>
          <CuboidCollider args={[3, 1.2, 6.5]} position={[0, 2.6, 0]} />
          <CuboidCollider args={[8, 0.25, 2.5]} position={[0, 2.3, -2.5]} />
        </RigidBody>
      )}
    </>
  )
}
