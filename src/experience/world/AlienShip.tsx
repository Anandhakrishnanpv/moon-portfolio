import { AutoColliders } from '../physics/AutoColliders'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE, PLANET_R } from './planet'
import { heightAtDir } from '../terrain/heightfield'
import { dirOfLocal, PAD, TUBE } from './cavePlace'
import { ALIEN_GLOW } from './cinema'
import { setPhase, story } from './story'
import { skyFrame } from './skyFrame'
import { MOTHERSHIP_DIR } from '../sky/Mothership'
import type { RoverPose } from '../rover/pose'

/**
 * The visitor: a small ship that leaves the mothership, crosses the sky over the player and sets down on
 * the far side of the moon beside the hidden crater (world/cavePlace.ts). When it has landed, footprints
 * appear one by one from its ramp to the cave — something unseen, walking in.
 *
 * Its design: the saucer of a thousand sightings — a wide gunmetal disc, a domed bridge ringed with
 * windows, warm lamps running round its rim, a lit hub beneath with a beam of the alien chartreuse
 * (world/cinema.ts). It turns slowly as it flies. *
 * Timeline (world/story.ts): a minute or two into free roaming — no cutscene, it just happens, seen or
 * not — a light leaves the mothership (`__alien.launch()` in dev); ~32 s in flight, a hover, a 9 s descent on its belly jets
 * with legs out and dust blown flat, then the walk. After the encounter in the cave, it lifts off and climbs
 * back to the mothership.
 */
/** When the ship leaves the mothership: a while into free roaming, never the same (it's not a cutscene). */
const LAUNCH_AFTER = 50 + Math.random() * 60
const WAKE_TO_DEPART = 6 // s after waking outside the cave before it lifts off
const FLIGHT = 34
const LEG1 = 12 // s: out of the mothership to over the player
const OVERHEAD = 3.5 // s hanging there
const HOVER = 3
const DESCENT = 9
const HOVER_H = 38

type Kind = 'hull' | 'dark' | 'glass' | 'glow' | 'lamp'
/** The saucer's lowest point under its hull (m below its centre plane), and how far its legs reach. */
const LIFT = 3.55

/**
 * The saucer: a wide disc of gunmetal (convex above, shallower below) with a lipped rim, a domed bridge
 * with a band of windows, a hub underneath; rings of warm lamps round the rim, the upper slope and the hub.
 * ~18.5 m across. Built about its centre plane (y up).
 */
function buildShip() {
  const parts: Record<Kind, THREE.BufferGeometry[]> = { hull: [], dark: [], glass: [], glow: [], lamp: [] }
  const add = (k: Kind, g: THREE.BufferGeometry, m?: THREE.Matrix4) => {
    let geo = g.index ? g.toNonIndexed() : g
    if (geo === g) geo = g.clone()
    g.dispose()
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
    if (m) geo.applyMatrix4(m)
    parts[k].push(geo)
  }
  const M = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) =>
    new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s))
  const ring = (n: number, r: number, y: number, fn: (a: number, p: THREE.Vector3) => void) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      fn(a, new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r))
    }
  }

  // The disc: a smooth profile from the underside's centre round the rim to the top's.
  const key = [
    [0.01, -1.2],
    [2.6, -1.2],
    [4.4, -1.0],
    [6.5, -0.7],
    [8.2, -0.36],
    [9.0, -0.12],
    [9.25, 0.05],
    [9.12, 0.22],
    [8.3, 0.46],
    [6.6, 0.86],
    [4.9, 1.27],
    [3.6, 1.5],
    [0.01, 1.58],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const prof = new THREE.SplineCurve(key).getPoints(120)
  add('hull', new THREE.LatheGeometry(prof, 192))
  // The rim's lip, and raised rings on the top (panel ridges).
  add('dark', new THREE.TorusGeometry(9.14, 0.16, 16, 192), M([0, 0.05, 0], [Math.PI / 2, 0, 0]))
  for (const [r, y] of [
    [5.5, 1.06],
    [7.45, 0.66],
  ])
    add('dark', new THREE.TorusGeometry(r, 0.05, 8, 160), M([0, y, 0], [Math.PI / 2, 0, 0]))
  // Hatches and vents round the top slope.
  ring(12, 6.4, 0.9, (a, p) => add('dark', new THREE.BoxGeometry(1.1, 0.12, 0.6), M([p.x, p.y, p.z], [0, -a, 0.43])))
  ring(24, 8.6, 0.33, (a, p) => add('dark', new THREE.BoxGeometry(0.35, 0.1, 0.18), M([p.x, p.y, p.z], [0, -a, 0.3])))
  // The bridge: a low dome, a band of windows round it, a mast on top.
  add('hull', new THREE.SphereGeometry(3.25, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2), M([0, 1.42, 0], [0, 0, 0], [1, 0.6, 1]))
  ring(18, 2.98, 1.86, (a, p) => add('glass', new THREE.BoxGeometry(0.85, 0.32, 0.12), M([p.x, p.y, p.z], [0, -a + Math.PI / 2, 0])))
  add('dark', new THREE.CylinderGeometry(0.05, 0.09, 0.9, 10), M([0, 3.75, 0]))
  add('lamp', new THREE.SphereGeometry(0.1, 12, 8), M([0, 4.22, 0]))
  // Underneath: the hub, its dome, the beam's lens.
  add('dark', new THREE.CylinderGeometry(3.0, 2.5, 0.5, 96), M([0, -1.42, 0]))
  add('hull', new THREE.SphereGeometry(2.1, 64, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M([0, -1.62, 0], [0, 0, 0], [1, 0.45, 1]))
  add('glow', new THREE.CircleGeometry(0.75, 48), M([0, -2.58, 0], [Math.PI / 2, 0, 0]))
  // The lamps: round the rim, round the upper slope, round the hub.
  ring(64, 9.28, 0.05, (a, p) => add('lamp', new THREE.BoxGeometry(0.24, 0.12, 0.08), M([p.x, p.y, p.z], [0, -a + Math.PI / 2, 0])))
  ring(36, 7.9, 0.54, (a, p) => add('lamp', new THREE.BoxGeometry(0.2, 0.06, 0.12), M([p.x, p.y, p.z], [0, -a + Math.PI / 2, 0.42])))
  ring(20, 2.75, -1.68, (_a, p) => add('lamp', new THREE.SphereGeometry(0.1, 10, 6), M([p.x, p.y, p.z])))

  const out: Partial<Record<Kind, THREE.BufferGeometry>> = {}
  for (const k of Object.keys(parts) as Kind[]) {
    out[k] = mergeGeometries(parts[k])!
    for (const g of parts[k]) g.dispose()
  }
  return out
}
/** A landing leg (its hip at the origin, extending down when deployed): a strut and a pad. */
function buildLeg() {
  const a = new THREE.CylinderGeometry(0.11, 0.15, 2.3, 12).translate(0, -1.15, 0)
  const b = new THREE.CylinderGeometry(0.2, 0.2, 0.5, 12).translate(0, -0.2, 0)
  const pad = new THREE.CylinderGeometry(0.45, 0.55, 0.12, 24).translate(0, -2.3, 0)
  const parts = [a, b, pad].map((g) => g.toNonIndexed())
  const g = mergeGeometries(parts)!
  for (const p of [a, b, pad, ...parts]) p.dispose()
  return g
}

/**
 * The hull: gunmetal, satin, its plates parted by fine seams — rings round the centre and spokes out from
 * it — each plate a shade apart.
 */
function alienHull() {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a9099, roughness: 0.3, metalness: 0.85 })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;').replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float rr = length(vSP.xz);
float ang = atan(vSP.z, vSP.x) / 6.2831853;
float ringSeam = smoothstep(0.04, 0.0, abs(fract(rr * 0.85) - 0.5) - 0.455);
float spoke = smoothstep(0.012, 0.0, abs(fract(ang * 24.0) - 0.5) - 0.488) * step(2.0, rr);
diffuseColor.rgb *= 1.0 - 0.5 * max(ringSeam, spoke);
float cell = fract(sin(dot(floor(vec2(rr * 0.85, ang * 24.0)), vec2(12.9898, 78.233))) * 43758.5453);
diffuseColor.rgb *= 0.86 + 0.22 * cell;`,
    )
  }
  m.customProgramCacheKey = () => 'saucer-hull'
  return m
}
/** The lamps: warm, running in a slow chase round the disc. */
function lampMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: veinT },
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; varying vec3 vP;
void main() {
  float a = atan(vP.z, vP.x) / 6.2831853;
  float chase = pow(0.5 + 0.5 * sin((a * 4.0 - uT * 0.35) * 6.2831853), 6.0);
  gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * (1.4 + 2.6 * chase), 1.0);
}`,
    toneMapped: false,
  })
}
const veinT = { value: 0 }

/** The footprints: three-toed and narrow, one stride apart, from the ramp to the cave and in. */
function footprintPath(rampFoot: { e: number; s: number }) {
  // Round the ship, over the crater's east rim, down its wall, across the floor to the mouth, and in.
  const pts: [number, number][] = [
    [rampFoot.e, rampFoot.s],
    [34, -4],
    [22, -9],
    [9, -12.5],
  ]
  for (let i = 0; i <= 4; i++) pts.push([TUBE[i][0], TUBE[i][1]])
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
      lamp: lampMaterial(),
    }),
    [],
  )
  // The pad, and the ship's resting frame: up, its nose toward the crater (and the cave's mouth).
  const site = useMemo(() => {
    const [dx, dy, dz] = dirOfLocal(PAD.e, PAD.s)
    const up = new THREE.Vector3(dx, dy, dz)
    const ground = up
      .clone()
      .multiplyScalar(PLANET_R + heightAtDir(dx, dy, dz, 0.25))
      .add(CENTRE)
    const [cx, cy, cz] = dirOfLocal(TUBE[0][0], TUBE[0][1])
    const toCave = new THREE.Vector3(cx, cy, cz).sub(up)
    toCave.addScaledVector(up, -toCave.dot(up)).normalize()
    const right = new THREE.Vector3().crossVectors(up, toCave)
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, toCave))
    // The ramp's foot: behind the ship (its hatch is aft).
    const east = new THREE.Vector3(...dirOfLocal(PAD.e + 1, PAD.s)).sub(up).normalize()
    const south = new THREE.Vector3(...dirOfLocal(PAD.e, PAD.s + 1)).sub(up).normalize()
    const back = toCave.clone().multiplyScalar(-10.5) // (out from under the rim, aft)
    const rampFoot = { e: PAD.e + back.dot(east), s: PAD.s + back.dot(south) }
    return { up, ground, q, rampFoot }
  }, [])
  // Footprints: an instanced decal, each laid on the ground; shown one by one.
  const prints = useMemo(() => {
    const steps = footprintPath(site.rampFoot)
    const g = new THREE.PlaneGeometry(0.34, 0.62)
    g.rotateX(-Math.PI / 2)
    const m = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: ALIEN_GLOW.clone() } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying float vDist; void main() { vUv = uv; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; varying vec2 vUv; varying float vDist;
// Three long toes and a narrow heel; pressed dark into the dust, a faint glow in the deepest of it.
float blob(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; return 1.0 - smoothstep(0.6, 1.0, dot(d, d)); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float heel = blob(p, vec2(0.0, -0.55), vec2(0.28, 0.36));
  float sole = blob(p, vec2(0.0, -0.05), vec2(0.34, 0.38));
  float t1 = blob(p, vec2(-0.42, 0.62), vec2(0.13, 0.34)), t2 = blob(p, vec2(0.0, 0.72), vec2(0.13, 0.36)), t3 = blob(p, vec2(0.42, 0.62), vec2(0.13, 0.34));
  float f = max(max(heel, sole), max(t1, max(t2, t3)));
  if (f < 0.02) discard;
  // (seen close: footprints; from afar they'd read as a long bright dashed line drawn on the moon)
  float near = 1.0 - smoothstep(18.0, 32.0, vDist);
  if (near <= 0.0) discard;
  gl_FragColor = vec4(uCol * f * f * 0.12 * near, f * 0.75 * near);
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
  // Dust blown out at touchdown and lift-off: points racing outward along the ground, fading.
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
  // A point of light that keeps the ship visible as a star when it is far (constant size on screen).
  const beacon = useMemo(() => {
    const m = new THREE.SpriteMaterial({
      map: glowTexture(),
      color: new THREE.Color(0.9, 1.4, 0.7),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
    })
    const s = new THREE.Sprite(m)
    s.renderOrder = 30
    return s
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
      beacon.material.map?.dispose()
      beacon.material.dispose()
    },
    [geo, legGeo, mats, prints, dust, beacon],
  )

  const ship = useRef<THREE.Group>(null)
  const legs = useRef<(THREE.Group | null)[]>([])
  const jets = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Mesh>(null)
  const [landed, setLanded] = useState(false)
  const st = useRef({
    ready: -1,
    path: null as null | { dirA: THREE.Vector3; radA: number; dirB: THREE.Vector3; radB: number; dirD: THREE.Vector3; radD: number },
    landedAt: -1,
    leftPad: false,
    walk: 0,
    up: null as null | { from: THREE.Vector3; to: THREE.Vector3 },
    prev: new THREE.Vector3(),
  })
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as unknown as { __alien?: unknown }
    w.__alien = {
      launch: () => (story.phase === 'quiet' ? setPhase('launch') : undefined),
      land: () => {
        st.current.path = { dirA: site.up, radA: 1, dirB: site.up, radB: 1, dirD: site.up, radD: 1 }
        setPhase('flight')
        story.t = FLIGHT + HOVER + DESCENT
      },
      site,
      ship: () => ship.current,
      prints: () => prints.mesh.count,
    }
  }, [site, prints])
  const tmp = useMemo(
    () => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3() }),
    [],
  )

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const t = clock.elapsedTime
    veinT.value = t
    const s = st.current
    const S = story
    S.t += dt
    const P = pose.current
    const o = ship.current
    if (!o) return
    const mDir = tmp.b.copy(MOTHERSHIP_DIR).applyQuaternion(skyFrame.q).normalize()
    // ── 1. A minute in, the eye is drawn to the mothership; a light leaves it. ──
    if (P.ready && s.ready < 0) s.ready = t
    if (S.phase === 'quiet' && s.ready >= 0 && t - s.ready > LAUNCH_AFTER) setPhase('launch')
    if (S.phase === 'launch') {
      {
        // Out of the mothership (just in front of it), down to hang over the player a moment, then on round
        // the moon to above the pad.
        const start = camera.position.clone().addScaledVector(mDir, 1380).sub(CENTRE)
        const over = P.position.clone().sub(CENTRE)
        s.path = {
          dirA: start.clone().normalize(),
          radA: start.length(),
          dirB: over.clone().normalize(),
          radB: over.length() + 95,
          dirD: site.up.clone(),
          radD: site.ground.distanceTo(CENTRE) + HOVER_H,
        }
        setPhase('flight')
      }
    }
    let jet = 0,
      legOut = 0,
      visible = false
    if (S.phase === 'flight' && s.path) {
      visible = true
      const e = S.t
      const path = s.path
      if (e < FLIGHT) {
        // Leg 1: easing out of the mothership and down to hang over the player; a pause, lights on it; leg 2:
        // on round the moon (high over it, never through it) to above the pad.
        const leg = (a: THREE.Vector3, ra: number, b: THREE.Vector3, rb: number, u: number, out: THREE.Vector3, lift: number) => {
          tmp.q.setFromUnitVectors(a, b)
          tmp.m.identity()
          const q = new THREE.Quaternion().slerp(tmp.q, u)
          const r = ra + (rb - ra) * u
          return out
            .copy(a)
            .applyQuaternion(q)
            .multiplyScalar(Math.max(r, PLANET_R + lift * Math.sin(Math.PI * u) + 30))
            .add(CENTRE)
        }
        const ease = (x: number) => x * x * (3 - 2 * x)
        const at = (e: number, out: THREE.Vector3) => {
          if (e < LEG1) return leg(path.dirA, path.radA, path.dirB, path.radB, ease(e / LEG1), out, 0)
          if (e < LEG1 + OVERHEAD) return leg(path.dirB, path.radB, path.dirB, path.radB, 0, out, 0).addScaledVector(path.dirB, 1.5 * Math.sin(t * 1.4))
          return leg(path.dirB, path.radB, path.dirD, path.radD, ease((e - LEG1 - OVERHEAD) / (FLIGHT - LEG1 - OVERHEAD)), out, 160)
        }
        at(e, o.position)
        at(Math.min(FLIGHT, e + 0.05), tmp.a)
        faceAlong(o, tmp.a.sub(o.position), dt)
        jet = e > LEG1 - 1.5 && e < LEG1 + OVERHEAD + 1 ? 0.7 : 0.3
        // The eye follows it down out of the sky and holds on it overhead, then lets it go.
      } else {
        // Hover, turn to face the crater, then down on the belly jets, legs out.
        const d = e - FLIGHT
        const u = d < HOVER ? 0 : Math.min(1, (d - HOVER) / DESCENT)
        const h = HOVER_H * Math.pow(1 - u, 2.4)
        o.position.copy(site.ground).addScaledVector(site.up, h + 0.02 * Math.sin(t * 9) * (1 - u))
        o.quaternion.slerp(site.q, 1 - Math.exp(-dt * 1.2))
        jet = 0.6 + 0.4 * (1 - u)
        legOut = Math.min(1, d / (HOVER + DESCENT * 0.6))
        if (h < 14) blowDust(Math.round((1 - h / 14) * 10))
        if (u >= 1) {
          setPhase('landed')
        }
      }
    }
    if (S.phase === 'landed' || S.phase === 'encounter' || S.phase === 'trip' || (S.phase === 'wake' && S.t < WAKE_TO_DEPART)) {
      visible = true
      o.position.copy(site.ground)
      o.quaternion.copy(site.q)
      legOut = 1
      if (s.landedAt < 0) {
        s.landedAt = t
        setLanded(true)
      }
    }
    if (S.phase === 'wake' && S.t >= WAKE_TO_DEPART) setPhase('depart')
    // ── 3. It leaves: straight up off its jets, then away and up toward the mothership, gone. ──
    if (S.phase === 'depart') {
      if (!s.leftPad) {
        s.leftPad = true
        setLanded(false) // (its colliders go with it)
      }
      visible = true
      const e = S.t
      if (!s.up) s.up = { from: site.ground.clone(), to: camera.position.clone().addScaledVector(mDir, 1450) }
      if (e < 6) {
        const u = e / 6
        o.position.copy(site.ground).addScaledVector(site.up, 46 * u * u)
        o.quaternion.copy(site.q)
        jet = 1
        legOut = 1 - u
        if (e < 2.5) blowDust(8)
      } else {
        const u = Math.min(1, (e - 6) / 13)
        const k = u * u * (3 - 2 * u)
        tmp.a.copy(site.ground).addScaledVector(site.up, 46)
        o.position.copy(tmp.a).lerp(s.up.to, Math.pow(k, 1.6))
        faceAlong(o, tmp.a.copy(s.up.to).sub(o.position), dt)
        jet = 0.5
        if (u >= 1) setPhase('done')
      }
    }
    o.scale.setScalar(visible ? 1 : 1e-6)
    // The walk: a print every 0.62 s from the ramp to the cave, from 4 s after landing.
    if (s.landedAt > 0) {
      const n = Math.min(prints.total, Math.floor(Math.max(0, t - s.landedAt - 4) / 0.62))
      if (n !== prints.mesh.count) prints.mesh.count = n
    }
    // Far, it is a moving star: the beacon holds ~10 px on screen; near, it fades out.
    const dist = o.position.distanceTo(camera.position)
    beacon.position.copy(o.position)
    beacon.scale.setScalar(visible ? dist * 0.012 : 1e-6)
    beacon.material.opacity = visible ? THREE.MathUtils.clamp((dist - 60) / 200, 0, 1) * (0.7 + 0.3 * Math.sin(t * 7)) : 0
    // For the sound.
    S.ship.on = visible
    S.ship.vel.copy(o.position).sub(s.prev).divideScalar(Math.max(dt, 1e-3))
    s.prev.copy(o.position)
    S.ship.pos.copy(o.position)
    S.ship.jet = visible ? jet : 0
    // Jets and lights.
    if (jets.current) jets.current.scale.setScalar(jet > 0.5 ? 1 : 1e-6)
    if (beam.current) {
      beam.current.scale.setScalar(jet > 0.5 && visible ? 1 : 1e-6)
      ;(beam.current.material as THREE.ShaderMaterial).uniforms.uK.value = jet
    }
    // It turns slowly in flight, settling still once down.
    if (spin.current) spin.current.rotation.y += dt * (s.landedAt > 0 && S.phase !== 'depart' ? 0.04 : 0.5)
    mats.glow.color.copy(ALIEN_GLOW).multiplyScalar((0.6 + jet) * (s.landedAt > 0 && jet < 0.1 ? 0.55 + 0.25 * Math.sin(t * 0.9) : 1))
    legs.current.forEach((l) => l && (l.scale.y = Math.max(0.05, legOut)))
    stepDust(dt)
  })

  function blowDust(n: number) {
    const pos = dust.p.geometry.attributes.position as THREE.BufferAttribute
    const life = dust.p.geometry.attributes.aLife as THREE.BufferAttribute
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(site.q)
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(site.q)
    for (let k = 0; k < n; k++) {
      const i = dust.next
      dust.next = (dust.next + 1) % dust.n
      const a = Math.random() * Math.PI * 2
      const dir = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a))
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
  function stepDust(dt: number) {
    const pos = dust.p.geometry.attributes.position as THREE.BufferAttribute
    const life = dust.p.geometry.attributes.aLife as THREE.BufferAttribute
    let any = false
    for (let i = 0; i < dust.n; i++) {
      const L = life.getX(i)
      if (L <= 0) continue
      any = true
      pos.setXYZ(i, pos.getX(i) + dust.vel[i * 3] * dt, pos.getY(i) + dust.vel[i * 3 + 1] * dt, pos.getZ(i) + dust.vel[i * 3 + 2] * dt)
      for (let c = 0; c < 3; c++) dust.vel[i * 3 + c] *= 1 - dt * 0.6
      life.setX(i, Math.max(0, L - dt * 0.45))
    }
    if (any) {
      pos.needsUpdate = true
      life.needsUpdate = true
    }
  }

  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uK: { value: 0 }, uCol: { value: ALIEN_GLOW.clone() } },
        vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main() { vL = -position.y / 40.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uK; uniform vec3 uCol; varying float vL; varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(uCol * c * clamp(1.0 - vL, 0.0, 1.0) * 0.12 * uK, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  )
  const beamGeo = useMemo(() => new THREE.ConeGeometry(7, 40, 32, 1, true).translate(0, -20, 0), [])
  useEffect(() => () => (beamMat.dispose(), beamGeo.dispose()), [beamMat, beamGeo])

  return (
    <>
      <group ref={ship} scale={1e-6}>
        {/* (lifted so the legs' pads, fully out, stand on the ground) */}
        <group position={[0, LIFT, 0]}>
          <group ref={spin}>
            <mesh geometry={geo.hull} material={mats.hull} castShadow receiveShadow />
            <mesh geometry={geo.dark} material={mats.dark} castShadow receiveShadow />
            <mesh geometry={geo.glass} material={mats.glass} />
            <mesh geometry={geo.lamp} material={mats.lamp} />
          </group>
          <mesh geometry={geo.glow} material={mats.glow} />
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2 + Math.PI / 6
            return (
              <group
                key={i}
                ref={(o) => void (legs.current[i] = o)}
                position={[Math.cos(a) * 4.6, -1.15, Math.sin(a) * 4.6]}
                rotation={[Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18]}
              >
                <mesh geometry={legGeo} material={mats.dark} castShadow />
              </group>
            )
          })}
          <group ref={jets}>
            {/* The lift: soft cones of light out of the hub. */}
            {[0, 1, 2, 3].map((i) => (
              <mesh key={i} position={[Math.cos(i * 1.571) * 1.3, -3.3, Math.sin(i * 1.571) * 1.3]} material={beamMat}>
                <coneGeometry args={[0.9, 2.4, 16, 1, true]} />
              </mesh>
            ))}
          </group>
          <mesh ref={beam} geometry={beamGeo} material={beamMat} position={[0, -2.6, 0]} />
        </group>
      </group>
      <primitive object={beacon} />
      <primitive object={prints.mesh} />
      <primitive object={dust.p} />
      {/* Landed: solid where it's drawn — the disc, its hub, the bridge, each leg (physics/AutoColliders.tsx;
          hand-placed cylinders before missed the legs and let a rover under the hull). Gone when it leaves. */}
      {landed && <AutoColliders root={ship} delay={400} />}
      {/* …and under the disc, a skirt down to the ground: the fitted hull only meets the ground at the hub,
          so a rover drove in under the rim and its mast and dish (not solid) went up through the hull. */}
      {landed && (
        <RigidBody type="fixed" colliders={false} position={site.ground.toArray()} quaternion={site.q.toArray() as [number, number, number, number]}>
          <CylinderCollider args={[1.2, 8.2]} position={[0, 2.1, 0]} />
        </RigidBody>
      )}
    </>
  )
}

/** Nose along `dir`, its up the local vertical, banking a little into turns; eased. */
function faceAlong(o: THREE.Object3D, dir: THREE.Vector3, dt: number) {
  if (dir.lengthSq() < 1e-8) return
  const up = o.position.clone().sub(CENTRE).normalize()
  // (mostly level: it climbs and dives on its jets, its nose only dipping a little)
  const f = dir.clone().addScaledVector(up, -dir.dot(up) * 0.85)
  if (f.lengthSq() < 1e-8) return
  f.normalize()
  const right = new THREE.Vector3().crossVectors(up, f).normalize()
  const u2 = new THREE.Vector3().crossVectors(f, right)
  const want = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, u2, f))
  o.quaternion.slerp(want, 1 - Math.exp(-dt * 3))
}

let glowTex: THREE.Texture | null = null
function glowTexture() {
  if (glowTex) return glowTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.15, 'rgba(255,255,255,0.6)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  glowTex = new THREE.CanvasTexture(c)
  return glowTex
}
