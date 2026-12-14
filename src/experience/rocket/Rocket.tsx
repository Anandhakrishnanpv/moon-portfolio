import { IGNITION_S, LAUNCH_S, launchTime, ship, useEnding } from '../../systems/story/ending'
import { ANISO } from '../../app/gpu'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { callout } from '../../systems/callouts'
import { earn, LIVERIES, useAchievements } from '../../systems/progress/achievements'
import { hangarWorld } from '../sky/Mothership'
import { CylinderCollider, BallCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { CENTRE, PLANET_R, altitude, chartPoint, frameAt, groundPoint, keepAbove } from '../world/planet'
import { MOON_GRAVITY } from '../world/constants'
import { STATIONS } from '../../content/stations'
import { L } from '../../content/scale'
import { MOTHERSHIP_DIR } from '../sky/Mothership'
import { skyFrame } from '../world/skyFrame'
import { fly, useFlight, ROCKET_FLIGHT } from '../../systems/flight/flight'
import { useReveal } from '../../stores/reveal'
import { useTour } from '../../systems/tour/tour'
import { useMap } from '../../systems/map/pauseMap'
import { controls } from '../../systems/input/controls'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * The rocket: a two-stage heavy lander of our own design, ~33 m tall, standing on four legs beside the
 * Certifications station. Key 2 hands the controls (and the camera, flown across: no cut) from the rover to it and
 * back.
 *
 * Flown as a body in space is: the main engine pushes along its nose, the moon's gravity pulls toward the centre
 * (1.62 m/s² at the surface, falling off with the square of the distance — the escape speed of this little moon is
 * ~25 m/s), and nothing else: no air, no drag; what speed it has, it keeps until a burn takes it away. It turns on
 * reaction-control torque (pitch, yaw, roll), with stability assist damping the turn once the keys are let go. It
 * stands on its legs, takes off, flies and sets down again (gently: the legs take the shock). The mothership, which
 * otherwise rides with the sky, is given a true place ~9.5 km off once the rocket is flown (sky/Mothership.tsx), so
 * it can be flown to and seen up close.
 *
 * Keys: Space thrust · Shift boost · W/S pitch · A/D yaw · Q/E roll · X retro (RCS against the drift) · 2 rover.
 */
const STATION = STATIONS.find((s) => s.id === 'certifications')!
const SPOT = { x: STATION.x - 24, z: STATION.z + 19 } // (chart m: beside the station, clear of its pad and ring)
/** Where the rocket stands (chart m): the worker rovers keep out of it (systems/workers/layout.ts). */
export const ROCKET_SPOT = SPOT
const MAIN = 16 // m/s² from the main engine at full throttle (~10× the surface gravity: it leaps)
const BOOST = 4.5 // × with Shift, for the long run out to the mothership
const RCS = 2.4 // rad/s² of turn
const MAX_W = 1.5 // rad/s
const RETRO = 7 // m/s² from the RCS thrusters, against the drift (X)
const COM = 11 // m: the centre of mass above the feet (the stack is ~33 m)
const TRUE_DISTANCE = 9500
/** Landing pads (chart m): set down on one for a score — closer to the middle and softer is better. */
export const PADS = [
  { id: 'north', name: 'North Pad', x: L(40), z: L(-230) },
  { id: 'east', name: 'East Pad', x: L(260), z: L(60) },
  { id: 'west', name: 'West Pad', x: L(-230), z: L(170) },
]
const PAD_R = 12
const FUEL_MAIN = 1 / 150 // of the tank per second at full throttle
const FUEL_BOOST = 1 / 38
/** the rocket's state, for its collider inside the physics world (RocketCollider) */
export const rocketLive = { p: null as THREE.Vector3 | null, q: null as THREE.Quaternion | null }

// ── The model (metres, feet at y = 0): a two-stage heavy lander of our own design, ~33 m from the pads to the
// escape tower's tip. Cream hull, ink roll pattern and interstage, a signal-yellow band, coral fins and escape motor,
// gold-foil thrust section, five engine bells, grid fins, RCS quads, a ring of cabin windows, four big legs.
// Hundreds of parts, merged into one mesh per finish: a handful of draw calls for the whole stack.
const R0 = 2.1
function buildRocket() {
  const g = new THREE.Group()
  const std = (color: number, roughness: number, metalness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const M = {
    cream: std(0xf2ead6, 0.5, 0.05),
    ink: std(0x1a1d2b, 0.42, 0.35),
    yellow: std(0xffc93a, 0.45, 0.1),
    coral: std(0xff5b4a, 0.48, 0.08),
    gold: std(0xc99a3e, 0.32, 1),
    steel: std(0x9aa3ad, 0.3, 0.9),
    bell: std(0x2a2d35, 0.34, 0.75, { side: THREE.DoubleSide }),
    glass: std(0x0b1a24, 0.08, 0.4, { emissive: new THREE.Color(0x29c7b8), emissiveIntensity: 0.55 }),
  }
  type K = keyof typeof M
  const parts: Record<K, THREE.BufferGeometry[]> = { cream: [], ink: [], yellow: [], coral: [], gold: [], steel: [], bell: [], glass: [] }
  const o = new THREE.Object3D()
  const Y = new THREE.Vector3(0, 1, 0)
  const ONE = new THREE.Vector3(1, 1, 1)
  /** a part: geometry, finish, placed by position and rotation */
  const put = (geo: THREE.BufferGeometry, k: K, x: number, y: number, z: number, q?: THREE.Quaternion | THREE.Euler) => {
    o.position.set(x, y, z)
    if (q instanceof THREE.Quaternion) o.quaternion.copy(q)
    else if (q) o.quaternion.setFromEuler(q)
    else o.quaternion.identity()
    o.scale.copy(ONE)
    o.updateMatrix()
    const gg = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(o.matrix)
    parts[k].push(gg)
  }
  /** a rod from a to b */
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, k: K, seg = 8) => {
    const m = a.clone().add(b).multiplyScalar(0.5)
    put(new THREE.CylinderGeometry(r, r, a.distanceTo(b), seg), k, m.x, m.y, m.z, new THREE.Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize()))
  }
  const ring = (y: number, r: number, tube: number, k: K) => put(new THREE.TorusGeometry(r, tube, 6, 64), k, 0, y, 0, new THREE.Euler(Math.PI / 2, 0, 0))
  const cyl = (y0: number, y1: number, rb: number, rt: number, k: K, seg = 48) => put(new THREE.CylinderGeometry(rt, rb, y1 - y0, seg), k, 0, (y0 + y1) / 2, 0)
  const at = (a: number, r: number, y: number) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)
  const face = (a: number) => new THREE.Quaternion().setFromAxisAngle(Y, a)

  // engines: a centre bell and four round it, their throats
  put(new THREE.CylinderGeometry(0.5, 1.05, 2.0, 32, 1, true), 'bell', 0, 2.2, 0)
  put(new THREE.CylinderGeometry(0.55, 0.5, 0.5, 20), 'steel', 0, 3.45, 0)
  for (let i = 0; i < 4; i++) {
    const p = at((i * Math.PI) / 2 + Math.PI / 4, 1.3, 2.45)
    put(new THREE.CylinderGeometry(0.34, 0.72, 1.5, 28, 1, true), 'bell', p.x, p.y, p.z)
    put(new THREE.CylinderGeometry(0.38, 0.34, 0.4, 16), 'steel', p.x, 3.4, p.z)
  }
  // heat shield, the gold-foil thrust section, the skirt
  cyl(3.55, 3.8, R0 * 0.96, R0 * 0.96, 'ink')
  cyl(3.8, 5.2, R0 * 0.97, R0, 'gold', 40)
  cyl(5.2, 5.6, R0 + 0.04, R0 + 0.04, 'ink')
  // the booster tank: cream, ring frames, the roll pattern (two bands of alternating ink quadrants)
  cyl(5.6, 16.6, R0, R0, 'cream', 64)
  for (const y of [5.6, 8.3, 11, 13.7, 16.6]) ring(y, R0 + 0.02, 0.05, 'ink')
  for (let b = 0; b < 2; b++)
    for (let qd = 0; qd < 2; qd++)
      put(new THREE.CylinderGeometry(R0 + 0.012, R0 + 0.012, 2.6, 24, 1, true, (qd * 2 + b) * (Math.PI / 2), Math.PI / 2), 'ink', 0, 9.65 + b * 2.7, 0)
  // a cable raceway, and stringers round the thrust section
  const ra = 0.55
  put(new THREE.BoxGeometry(0.22, 10.6, 0.16), 'steel', Math.sin(ra) * (R0 + 0.08), 11.1, Math.cos(ra) * (R0 + 0.08), face(ra))
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    const p = at(a, R0 * 0.985, 4.5)
    put(new THREE.BoxGeometry(0.07, 1.3, 0.06), 'ink', p.x, p.y, p.z, face(a))
  }
  // fins: four big swept coral fins with ink tips
  const fin = new THREE.Shape()
  fin.moveTo(0, 0)
  fin.lineTo(2.3, -1.2)
  fin.lineTo(2.3, 0.4)
  fin.lineTo(0, 5.0)
  fin.closePath()
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 })
  finGeo.translate(0, 0, -0.08)
  const tipGeo = new THREE.BoxGeometry(0.14, 1.7, 0.26)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    const p = at(a, R0 - 0.04, 5.0)
    put(finGeo, 'coral', p.x, p.y, p.z, face(a - Math.PI / 2))
    const tp = at(a, R0 + 2.3, 4.6)
    put(tipGeo, 'ink', tp.x, tp.y, tp.z, face(a))
  }
  // grid fins at the top of the booster: lattice panels on hinge arms
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const c = at(a, R0 + 0.7, 15.6)
    const q = face(a)
    const lx = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    put(new THREE.BoxGeometry(1.3, 0.08, 1.0), 'ink', c.x, c.y + 0.55, c.z, q)
    put(new THREE.BoxGeometry(1.3, 0.08, 1.0), 'ink', c.x, c.y - 0.55, c.z, q)
    for (let k = -2; k <= 2; k++) {
      const p = c.clone().addScaledVector(lx, k * 0.31)
      put(new THREE.BoxGeometry(0.05, 1.1, 0.95), 'ink', p.x, p.y, p.z, q)
    }
    for (let k = -1; k <= 1; k++) put(new THREE.BoxGeometry(1.3, 0.04, 0.95), 'steel', c.x, c.y + k * 0.3, c.z, q)
    rod(at(a, R0 + 0.05, 15.6), at(a, R0 + 0.22, 15.6), 0.12, 'steel')
  }
  // interstage: ink, with vents
  cyl(16.6, 18.4, R0, R0, 'ink', 48)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const p = at(a, R0 + 0.02, 17.5)
    put(new THREE.BoxGeometry(0.42, 0.9, 0.06), 'steel', p.x, p.y, p.z, face(a))
  }
  // the upper stage: cream, a signal-yellow band, frames, RCS quads
  cyl(18.4, 23.3, R0, R0, 'cream', 64)
  cyl(21.0, 21.7, R0 + 0.02, R0 + 0.02, 'yellow', 64)
  for (const y of [18.4, 23.3]) ring(y, R0 + 0.02, 0.05, 'ink')
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const p = at(a, R0 + 0.16, 22.6)
    const q = face(a)
    put(new THREE.BoxGeometry(0.55, 0.55, 0.32), 'ink', p.x, p.y, p.z, q)
    const tan = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
    for (const d of [0.32, -0.32]) {
      const n = p.clone().addScaledVector(tan, d)
      put(new THREE.ConeGeometry(0.09, 0.2, 10), 'steel', n.x, n.y, n.z, new THREE.Quaternion().setFromUnitVectors(Y, tan.clone().multiplyScalar(Math.sign(d))))
    }
    put(new THREE.ConeGeometry(0.09, 0.2, 10), 'steel', p.x, p.y + 0.34, p.z)
  }
  // the cabin: a cone frustum, ink tiles at its base, a ring of six windows, a hatch
  const rb = R0,
    rt = 1.15,
    c0 = 23.3,
    c1 = 27.3
  cyl(c0, c0 + 0.3, rb + 0.03, rb - 0.04, 'ink', 64)
  cyl(c0 + 0.3, c1, rb - 0.04, rt, 'cream', 64)
  const slope = (rb - rt) / (c1 - c0)
  const Z = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    const y = 24.8
    const p = at(a, rb - slope * (y - c0) + 0.02, y)
    const q = new THREE.Quaternion().setFromUnitVectors(Z, new THREE.Vector3(Math.sin(a), slope, Math.cos(a)).normalize())
    put(new THREE.CircleGeometry(0.3, 24), 'glass', p.x, p.y, p.z, q)
    put(new THREE.TorusGeometry(0.33, 0.05, 6, 24), 'steel', p.x, p.y, p.z, q)
  }
  {
    const q = new THREE.Quaternion().setFromUnitVectors(Z, new THREE.Vector3(0, slope, 1).normalize())
    const r = rb - slope * (26 - c0) + 0.03
    put(new THREE.BoxGeometry(0.9, 1.1, 0.06), 'ink', 0, 26.0, r, q)
    put(new THREE.BoxGeometry(0.3, 0.06, 0.08), 'yellow', 0, 26.15, r + 0.05, q)
  }
  // docking collar, the escape tower (a truss), its coral motor, nozzles and spike
  cyl(c1, c1 + 0.5, 0.8, 0.75, 'steel', 32)
  const tb = c1 + 0.5,
    tt = tb + 2.6
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    rod(at(a, 0.7, tb), at(a, 0.32, tt), 0.05, 'ink')
    rod(at(a, 0.7, tb), at(a + Math.PI / 2, 0.5, tb + 1.3), 0.035, 'ink')
  }
  ring(tb + 1.3, 0.5, 0.04, 'ink')
  cyl(tt, tt + 1.9, 0.36, 0.36, 'coral', 24)
  for (let i = 0; i < 4; i++) {
    const p = at((i * Math.PI) / 2, 0.36, tt + 0.35)
    put(new THREE.ConeGeometry(0.1, 0.35, 10), 'ink', p.x, p.y, p.z, new THREE.Quaternion().setFromUnitVectors(Y, new THREE.Vector3(p.x, -0.6, p.z).normalize()))
  }
  put(new THREE.ConeGeometry(0.36, 1.0, 24), 'cream', 0, tt + 2.4, 0)
  rod(new THREE.Vector3(0, tt + 2.85, 0), new THREE.Vector3(0, tt + 3.6, 0), 0.03, 'steel')
  // legs: a main strut (telescoping lower half), two side braces, a hinge housing, a big footpad
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const top = at(a, R0 * 0.98, 5.1)
    const foot = at(a, 5.6, 0.45)
    const knee = top.clone().lerp(foot, 0.5)
    rod(top, knee, 0.17, 'ink', 12)
    rod(knee.clone().lerp(top, 0.1), foot, 0.22, 'steel', 12)
    put(new THREE.BoxGeometry(0.7, 0.7, 0.5), 'ink', top.x, top.y, top.z, face(a))
    for (const s of [-1, 1]) rod(at(a + s * 0.42, R0 * 0.98, 3.75), top.clone().lerp(foot, 0.72), 0.08, 'steel')
    put(new THREE.CylinderGeometry(0.85, 1.0, 0.24, 28), 'ink', foot.x, 0.12, foot.z)
    put(new THREE.CylinderGeometry(0.3, 0.6, 0.3, 20), 'steel', foot.x, 0.38, foot.z)
  }
  // an umbilical plate at the back
  {
    const p = at(Math.PI, R0 + 0.06, 6.6)
    put(new THREE.BoxGeometry(0.8, 1.2, 0.12), 'ink', p.x, p.y, p.z, face(Math.PI))
  }

  for (const k of Object.keys(parts) as K[]) {
    if (!parts[k].length) continue
    const m = new THREE.Mesh(mergeGeometries(parts[k]), M[k])
    m.castShadow = k !== 'glass'
    m.receiveShadow = true
    g.add(m)
  }
  // the markings: a mission patch and a stacked "AP-01", painted down the booster's front
  g.add(markings())
  // (the finishes a livery recolours: systems/progress/achievements.ts)
  g.userData.mats = M
  return g
}

function markings() {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 1024
  const x = c.getContext('2d')!
  const disc = (cx: number, cy: number, r: number, col: string) => {
    x.fillStyle = col
    x.beginPath()
    x.arc(cx, cy, r, 0, Math.PI * 2)
    x.fill()
  }
  // the patch: an ink ring, a yellow field, a crescent moon, a coral star
  disc(128, 140, 104, '#1a1d2b')
  disc(128, 140, 88, '#ffc93a')
  disc(118, 140, 52, '#f2ead6')
  disc(142, 124, 46, '#ffc93a')
  disc(176, 92, 10, '#ff5b4a')
  // the name, stacked
  x.fillStyle = '#1a1d2b'
  x.font = '900 150px "Arial Black", "Helvetica Neue", sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  ;['A', 'P', '–', '0', '1'].forEach((ch, i) => x.fillText(ch, 128, 330 + i * 150))
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = ANISO
  const geo = new THREE.CylinderGeometry(R0 + 0.02, R0 + 0.02, 7.2, 24, 1, true, -0.32, 0.64)
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  const m = new THREE.Mesh(geo, mat)
  m.position.y = 12.4
  m.rotation.y = -0.9 // (clear of the raceway)
  m.receiveShadow = true
  return m
}

// The exhaust: a hot core inside a longer, cooler plume, flickering; its length the throttle.
const FLAME_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const FLAME_FS = /* glsl */ `
uniform float uT; uniform float uK; uniform vec3 uHot; uniform vec3 uCool;
varying vec2 vUv;
void main() {
  float y = vUv.y; // 1 at the nozzle, 0 at the tip
  float n = sin(vUv.x * 40.0 + uT * 50.0) * 0.5 + sin(vUv.x * 17.0 - uT * 31.0) * 0.5;
  float a = pow(y, 1.6) * (0.75 + 0.25 * n) * uK;
  vec3 c = mix(uCool, uHot, pow(y, 2.5));
  gl_FragColor = vec4(c * a * 2.2, a);
}`

export function Rocket({ rover }: { rover: React.RefObject<RoverPose> }) {
  const { camera } = useThree()
  const model = useMemo(buildRocket, [])
  const flame = useMemo(() => {
    const mk = (r: number, len: number, hot: number, cool: number) => {
      const geo = new THREE.CylinderGeometry(r * 0.35, r, len, 24, 1, true)
      geo.translate(0, -len / 2, 0)
      const mat = new THREE.ShaderMaterial({
        vertexShader: FLAME_VS,
        fragmentShader: FLAME_FS,
        uniforms: { uT: { value: 0 }, uK: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uCool: { value: new THREE.Color(cool) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      })
      const m = new THREE.Mesh(geo, mat)
      m.position.y = 1.2
      m.frustumCulled = false
      return m
    }
    const g = new THREE.Group()
    const core = mk(1.0, 4.6, 0xfff6e0, 0xffb347)
    const plume = mk(2.3, 14, 0xffe2a8, 0x29c7b8)
    g.add(plume, core)
    // (no light of its own: a light switched on adds to the scene's count, and every material in the world
    // recompiles — the first burn froze the game for seconds)
    return { g, core, plume }
  }, [])
  useEffect(() => void model.add(flame.g), [model, flame])
  // the livery chosen in the menu's Progress tab (unlocked by achievements)
  useEffect(() => {
    const apply = () => {
      const l = LIVERIES.find((x) => x.id === useAchievements.getState().livery) ?? LIVERIES[0]
      const M = model.userData.mats as Record<string, THREE.MeshStandardMaterial>
      M.cream.color.setHex(l.cream)
      M.ink.color.setHex(l.ink)
      M.yellow.color.setHex(l.yellow)
      M.coral.color.setHex(l.coral)
      M.gold.color.setHex(l.id === 'gold' ? 0xe6c06a : 0xc99a3e)
    }
    apply()
    return useAchievements.subscribe((s, o) => s.livery !== o.livery && apply())
  }, [model])
  // the landing pads: a ring of yellow beacons on the ground and a light column, seen from the air
  const pads = useMemo(
    () =>
      PADS.map((d) => {
        const p = chartPoint(d.x, d.z)
        groundPoint(p, p, 1)
        return { ...d, p, up: frameAt(p).up.clone() }
      }),
    [],
  )
  if (import.meta.env.DEV) (globalThis as unknown as { __pads: typeof pads }).__pads = pads
  const padMarks = useMemo(() => {
    const g = new THREE.Group()
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false })
    const colMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, toneMapped: false, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending })
    const bump = new THREE.CylinderGeometry(0.35, 0.5, 0.5, 8)
    const col = new THREE.CylinderGeometry(0.45, 0.45, 160, 12, 1, true)
    col.translate(0, 80, 0)
    for (const pd of pads) {
      const f = frameAt(pd.p)
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2
        const q = chartPoint(PADS.find((x) => x.id === pd.id)!.x + Math.cos(a) * PAD_R, PADS.find((x) => x.id === pd.id)!.z + Math.sin(a) * PAD_R)
        groundPoint(q, q, 1)
        const m = new THREE.Mesh(bump, mat)
        m.position.copy(q)
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.up)
        g.add(m)
      }
      const c = new THREE.Mesh(col, colMat)
      c.position.copy(pd.p)
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.up)
      c.frustumCulled = false
      g.add(c)
    }
    return g
  }, [pads])
  // the docking beacon: a ring at the mothership's hangar mouth while flying (drawn pulled in with the ship's
  // picture: sky/Mothership.tsx)
  const beacon = useMemo(() => {
    const g = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(120, 7, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x2fd8c4, toneMapped: false, fog: false, transparent: true, opacity: 0.95, depthWrite: false }),
    )
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(112, 64),
      new THREE.MeshBasicMaterial({ color: 0x2fd8c4, toneMapped: false, fog: false, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
    )
    g.add(ring, disc)
    g.renderOrder = 960
    g.frustumCulled = false
    ring.frustumCulled = disc.frustumCulled = false
    g.scale.setScalar(1e-6) // (drawn from the start, tiny: compiled with the world, never on the first flight)
    return { g, ring, disc }
  }, [])

  // the state: where (the feet), how fast, which way, how fast it turns (in its own frame)
  const st = useMemo(() => {
    const p = chartPoint(SPOT.x, SPOT.z)
    const f = frameAt(p)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), f.up)
    // turned so its ladder faces the station
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 2.2))
    return { home: q.clone(), resets: 0, p, v: new THREE.Vector3(), q, w: new THREE.Vector3(), throttle: 0, landed: true, keys: new Set<string>(), cam: null as null | { p: THREE.Vector3; q: THREE.Quaternion; u: number }, off: new THREE.Vector3(), up: new THREE.Vector3(), fov: 62, wasLanded: true, wasBoost: false, hitSpeed: 0, maxAlt: 0, docked: false, clear: true, mouth: new THREE.Vector3(), out: new THREE.Vector3() }
  }, [])
  const t = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), n: new THREE.Vector3(), top: new THREE.Vector3(), up: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4() }), [])
  const group = useRef<THREE.Group>(null)
  if (import.meta.env.DEV) (globalThis as unknown as { __rocket: typeof st }).__rocket = st

  // key 2: to the rocket and back; the keys it flies by
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]')) return
      if ((e.code === 'Digit2' || e.code === 'Numpad2') && ROCKET_FLIGHT) {
        if (e.repeat) return
        const rv = useReveal.getState()
        if (!rv.started || rv.stage !== 'done' || useTour.getState().mode !== 'explore' || useMap.getState().open) return
        const on = !useFlight.getState().on
        if (on) {
          // the camera flies over from wherever it is
          st.cam = { p: camera.position.clone(), q: camera.quaternion.clone(), u: 0 }
          // the mothership given its true place, ~9.5 km off along where it hangs in the sky
          fly.anchor = MOTHERSHIP_DIR.clone().applyQuaternion(skyFrame.q).normalize().multiplyScalar(TRUE_DISTANCE).add(camera.position)
        } else {
          fly.glideFrom = { p: camera.position.clone(), q: camera.quaternion.clone() }
          fly.anchor = null
          st.keys.clear()
        }
        controls.setLock('rocket', on)
        useFlight.getState().set(on)
        document.body.dataset.flying = on ? '1' : '0'
        return
      }
      if (!useFlight.getState().on) return
      if (['Space', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'KeyQ', 'KeyE', 'KeyX', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault()
        st.keys.add(e.code)
      }
    }
    const onUp = (e: KeyboardEvent) => st.keys.delete(e.code)
    const blur = () => st.keys.clear()
    addEventListener('keydown', onDown)
    addEventListener('keyup', onUp)
    addEventListener('blur', blur)
    return () => {
      removeEventListener('keydown', onDown)
      removeEventListener('keyup', onUp)
      removeEventListener('blur', blur)
      controls.setLock('rocket', false)
    }
  }, [camera, st])

  // (first of the frame: the rocket moves, then the camera takes its place — before the sky is set round it)
  useFrame(({ clock }, rawDt) => {
    const paused = useMap.getState().open
    const dt = paused ? 0 : Math.min(rawDt, 0.05)
    const on = useFlight.getState().on
    const k = st.keys
    const tk = fly.touchKeys
    const has = (...c: string[]) => c.some((x) => k.has(x) || tk.has(x))
    // the touch stick: up pitches over, sideways yaws (analogue)
    const ts = on ? controls.touch.state() : { throttle: 0, steer: 0 }
    // throttle spools up and down (a real engine isn't a switch)
    const gp = controls.pad()
    const padOn = on && gp.connected
    // the story's ending (systems/story/ending.ts): the launch lights the engines after the countdown
    const ending = useEnding.getState()
    const lt = ending.phase !== 'idle' ? launchTime() : -1 // (the launch, and behind the closing card)
    if (ending.resets !== st.resets) {
      // (keep exploring: back on its legs where it stood)
      st.resets = ending.resets
      st.p.copy(chartPoint(SPOT.x, SPOT.z))
      st.v.set(0, 0, 0)
      st.w.set(0, 0, 0)
      st.q.copy(st.home)
      st.landed = true
    }
    const launchWant = lt < IGNITION_S ? 0 : lt < IGNITION_S + 1.2 ? 0.55 : 1
    const want = lt >= 0 ? launchWant : on && fly.fuel > 0 ? Math.max(has('Space') ? 1 : 0, padOn ? Math.max(0, gp.throttle) : 0) : 0
    st.throttle += (want - st.throttle) * (1 - Math.exp(-dt * 7))
    if (st.throttle < 0.002) st.throttle = 0
    const boost = on && fly.fuel > 0 && (has('ShiftLeft', 'ShiftRight') || (padOn && gp.turbo))
    // turn input, in the rocket's own frame: x pitch, y roll, z yaw
    const ix = on ? THREE.MathUtils.clamp((has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + ts.throttle, -1, 1) : 0
    const iz = on ? THREE.MathUtils.clamp((has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) - ts.steer, -1, 1) : 0
    const iy = on ? THREE.MathUtils.clamp((has('KeyE') ? 1 : 0) - (has('KeyQ') ? 1 : 0) + (padOn ? gp.lookX : 0), -1, 1) : 0
    const ixp = padOn ? -gp.lookY : 0
    const izp = padOn ? -gp.steer : 0
    // docked in the mothership's hangar: held there (the ship's frame) until Space takes it out
    const mouth = on && fly.anchor ? hangarWorld(st.mouth, st.out) : null
    if (st.docked) {
      if (!mouth || !on) st.docked = false
      else {
        st.p.lerp(t.a.copy(mouth).addScaledVector(st.out, -170), 1 - Math.exp(-dt * 2))
        st.v.set(0, 0, 0)
        st.w.set(0, 0, 0)
        st.throttle = 0
        if (has('Space')) {
          st.docked = false
          st.clear = false // (not again until it's well out)
          st.v.copy(st.out).multiplyScalar(18)
          callout('UNDOCKED!', 'teal', { y: 32 })
        }
      }
    }
    fly.docked = st.docked
    // fixed small steps: steady at any frame rate
    const n = st.docked ? 0 : Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      const N = t.n.set(0, 1, 0).applyQuaternion(st.q)
      // gravity at the centre of mass, falling off as 1/r²
      const com = t.a.copy(st.p).addScaledVector(N, COM)
      const r = com.distanceTo(CENTRE)
      const gk = MOON_GRAVITY * (PLANET_R / r) ** 2
      const acc = t.b.copy(CENTRE).sub(com).multiplyScalar(gk / r)
      acc.addScaledVector(N, st.throttle * MAIN * (boost ? BOOST : 1))
      // retro: the RCS pushing against the drift
      if (on && (has('KeyX') || (padOn && gp.throttle < -0.3)) && !st.landed) {
        const sp = st.v.length()
        if (sp > 0.05) acc.addScaledVector(st.v, -Math.min(RETRO, sp / h) / sp)
      }
      st.v.addScaledVector(acc, h)
      st.p.addScaledVector(st.v, h)
      // the turn: torque from the keys; let go, the stability assist takes the turn out
      const turn = (inp: number, w: number) => (inp !== 0 ? inp * RCS : -Math.sign(w) * Math.min(Math.abs(w) / h, RCS * 1.6))
      st.w.x += turn(THREE.MathUtils.clamp(ix + ixp, -1, 1), st.w.x) * h
      st.w.y += turn(iy, st.w.y) * h
      st.w.z += turn(THREE.MathUtils.clamp(iz + izp, -1, 1), st.w.z) * h
      st.w.clampLength(0, MAX_W)
      if (!st.landed) {
        t.q.setFromAxisAngle(t.c.copy(st.w).normalize(), st.w.length() * h)
        if (st.w.lengthSq() > 1e-10) st.q.multiply(t.q).normalize()
      }
      // the ground: the feet can't go below it; landing takes the speed into the ground away (the legs' give),
      // drags the slide out, and settles it upright on its legs
      const alt = altitude(st.p, 1)
      const up = t.up.copy(st.p).sub(CENTRE).normalize()
      if (alt <= 0) {
        groundPoint(st.p, st.p, 1)
        const vn = st.v.dot(up)
        if (vn < 0) st.v.addScaledVector(up, -vn)
        const lift = st.throttle * MAIN * (boost ? BOOST : 1) * Math.max(0, N.dot(up))
        if (lift <= gk * 1.02) {
          st.landed = true
          st.v.multiplyScalar(Math.exp(-h * 6))
        }
      } else if (alt > 0.25) st.landed = false
      if (st.landed) {
        // upright on its legs, keeping its heading
        t.q2.setFromUnitVectors(N, up).multiply(st.q)
        st.q.slerp(t.q2, 1 - Math.exp(-h * 4))
        st.w.multiplyScalar(Math.exp(-h * 8))
        // lifting off: the engine has to beat the weight
        if (st.throttle * MAIN * (boost ? BOOST : 1) > gk * 1.05) st.landed = false
        else if (st.v.lengthSq() < 0.01) st.v.set(0, 0, 0)
      }
    }
    // fuel: burnt by the engine (boost four times as fast), topped up on the ground and in the hangar
    if (on) fly.fuel = Math.max(0, fly.fuel - st.throttle * (boost ? FUEL_BOOST : FUEL_MAIN) * dt)
    if (st.landed || st.docked) fly.fuel = Math.min(1, fly.fuel + dt / (st.docked ? 2 : 14))
    if (on && fly.fuel <= 0 && st.throttle > 0.05) callout('OUT OF FUEL!', 'coral', { gap: 6, y: 30 })
    rocketLive.p = st.p
    if (!ship.ready && st.landed) {
      ship.pos.copy(st.p)
      ship.ready = true
    }
    rocketLive.q = st.q
    // the model, and its flame
    const g = group.current
    if (g) {
      g.position.copy(st.p)
      g.quaternion.copy(st.q)
    }
    const fk = st.throttle * (boost ? 1.35 : 1)
    flame.core.material.uniforms.uK.value = fk
    flame.plume.material.uniforms.uK.value = fk * 0.8
    flame.core.material.uniforms.uT.value = clock.elapsedTime
    flame.plume.material.uniforms.uT.value = clock.elapsedTime
    const flick = 0.9 + 0.1 * Math.sin(clock.elapsedTime * 47)
    flame.core.scale.set(1, (0.4 + fk) * flick, 1)
    flame.plume.scale.set(1 + fk * 0.2, (0.3 + fk * 1.4) * flick, 1 + fk * 0.2)
    // (always drawn, at zero when the engine is off: compiled with the world, never on the first burn)
    // the words for it (components/Callouts.tsx): lift-off, touchdown (how hard), a boost lit
    if (on) {
      if (st.wasLanded && !st.landed) {
        callout('LIFT-OFF!', 'yellow', { size: 1.1, y: 30 })
        earn('liftoff')
      }
      if (!st.wasLanded && st.landed) {
        callout(st.hitSpeed > 6 ? 'CRUNCH!' : 'TOUCHDOWN!', st.hitSpeed > 6 ? 'coral' : 'teal', { y: 34 })
        if (st.maxAlt > 100 && st.hitSpeed < 5) earn('soft-landing')
        // on a pad: a score for how close to the middle, and how soft
        if (st.maxAlt > 30) {
          let best = { d: 1e9, i: -1 }
          pads.forEach((pp, i) => {
            const d = pp.p.distanceTo(st.p)
            if (d < best.d) best = { d, i }
          })
          if (best.i >= 0 && best.d < PAD_R) {
            const score = Math.round(1000 * (1 - best.d / PAD_R) * (1 - Math.min(st.hitSpeed, 8) / 16))
            fly.score = score
            callout(best.d < 2.5 ? 'BULLSEYE!' : 'ON THE PAD!', 'yellow', { size: 1.2, y: 28 })
            callout(`${score} PTS`, 'teal', { size: 0.9, y: 40, gap: 0 })
            earn('pinpoint')
            try {
              const k = 'moon_poto.pad.' + PADS[best.i].id
              if (score > Number(localStorage.getItem(k) || 0)) localStorage.setItem(k, String(score))
            } catch {
              // (no storage)
            }
          }
        }
        st.maxAlt = 0
      }
      if (!st.landed) st.maxAlt = Math.max(st.maxAlt, Math.max(0, altitude(st.p, 1)))
      if (st.maxAlt > 1000) earn('high-flyer')
      // docking: into the hangar's mouth, slowly enough
      fly.dock = mouth ? st.p.distanceTo(mouth) : 0
      if (fly.dock > 400) st.clear = true
      if (mouth && st.clear && !st.docked && fly.dock < 190 && st.v.length() < 45) {
        st.docked = true
        callout('DOCKED!', 'yellow', { size: 1.3, y: 30 })
        earn('docked')
      }
      if (boost && st.throttle > 0.4 && !st.wasBoost) callout('WHOOSH!', 'pink', { size: 1.15, gap: 3 })
    }
    st.wasLanded = st.landed
    st.wasBoost = boost && st.throttle > 0.4
    if (!st.landed) st.hitSpeed = Math.max(0, -st.v.dot(t.up.copy(st.p).sub(CENTRE).normalize()))
    // readings
    const up = t.up.copy(st.p).sub(CENTRE).normalize()
    fly.speed = st.v.length()
    fly.climb = st.v.dot(up)
    fly.alt = Math.max(0, altitude(st.p, 1))
    fly.throttle = st.throttle
    fly.boost = boost
    fly.landed = st.landed
    fly.dist = fly.anchor ? fly.anchor.distanceTo(st.p) : 0
    fly.pad = pads.reduce((m, pp) => Math.min(m, pp.p.distanceTo(st.p)), 1e9)
    fly.roverDist = rover.current.ready ? rover.current.position.distanceTo(st.p) : 1e9

    // the beacon at the hangar, pulled in with the ship's picture (its scale: what the ship is drawn at)
    if (mouth && fly.anchor) {
      const da = Math.max(1, fly.anchor.distanceTo(camera.position))
      const k = Math.min(1, 1500 / da)
      beacon.g.position.copy(mouth).sub(camera.position).multiplyScalar(k).add(camera.position)
      beacon.g.quaternion.setFromUnitVectors(t.n.set(0, 0, 1), st.out)
      const pulse = 1 + 0.06 * Math.sin(clock.elapsedTime * 3)
      beacon.g.scale.setScalar(k * pulse * (st.docked ? 0.0001 : 1))
      ;(beacon.disc.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.06 * Math.sin(clock.elapsedTime * 3)
    } else beacon.g.scale.setScalar(1e-6)
    // (the pads' marks go with the ground once the round globe has taken over, high up: camera/OrbitMoon.tsx)
    padMarks.visible = ROCKET_FLIGHT && fly.high < 0.9
    // ── the launch, watched from the ground: a camera set off to one side, low, tilting up as it climbs ──
    if (lt >= 0) {
      const U = t.up.copy(CENTRE).negate().add(chartPoint(SPOT.x, SPOT.z)).normalize()
      const base = chartPoint(SPOT.x, SPOT.z)
      const side = t.c.set(1, 0, 0).applyQuaternion(st.home).projectOnPlane(U).normalize()
      const back = t.b.set(0, 0, 1).applyQuaternion(st.home).projectOnPlane(U).normalize()
      // (drifting slowly round as the countdown runs, then held while it climbs)
      const sweep = Math.min(1, lt / IGNITION_S)
      camera.position.copy(base).addScaledVector(side, 62 - 14 * sweep).addScaledVector(back, 40 + 8 * sweep)
      keepAbove(camera.position, 3)
      camera.position.addScaledVector(U, 1.5)
      const climb = Math.max(0, altitude(st.p, 1))
      const look = t.a.copy(st.p).addScaledVector(U, 12 + climb * 0.15)
      camera.up.copy(U)
      camera.lookAt(look)
      // (a shake as the engines light, the ground rumbling)
      const rumble = lt > IGNITION_S && lt < IGNITION_S + 4 ? 0.06 * (1 - (lt - IGNITION_S) / 4) : 0
      if (rumble) camera.position.add(t.n.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(rumble))
      const cam = camera as THREE.PerspectiveCamera
      const fov = THREE.MathUtils.clamp(46 - climb * 0.02, 30, 46)
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
      camera.updateMatrixWorld()
      if (lt > LAUNCH_S && ending.phase === 'launch') useEnding.setState({ phase: 'end' })
      return
    }
    if (!on) return
    // ── the camera: a chase above and behind, steady, leaning into the turns; flown over from where it was ──
    const N = t.n.set(0, 1, 0).applyQuaternion(st.q)
    const T = t.c.set(0, 0, -1).applyQuaternion(st.q) // the rocket's "top" (the side away from its ladder)
    const centre = t.top.copy(st.p).addScaledVector(N, 14)
    // offset: behind the tail and above, more behind as it goes faster; smoothed in the rocket's frame (no lag at speed)
    // (and lifted along the local vertical, so the moon stays in the picture: level with the rocket as it climbs
    // straight up, above and behind as it flies over the ground)
    const U = t.up.copy(st.p).sub(CENTRE).normalize()
    const back = (st.landed ? 6 : 20) + Math.min(26, fly.speed * 0.1)
    t.a.copy(T).multiplyScalar(48).addScaledVector(N, -back).addScaledVector(U, 12 + 0.5 * back)
    st.off.lerp(t.a, 1 - Math.exp(-rawDt * 3.5))
    // (up is the moon's up, wherever the rocket points: the horizon stays level, as a chase camera keeps it)
    st.up.lerp(U, 1 - Math.exp(-rawDt * 3)).normalize()
    camera.position.copy(centre).add(st.off)
    keepAbove(camera.position, 2.5)
    const lookAt = t.a.copy(centre).addScaledVector(N, st.landed ? 0 : 6).add(t.b.copy(st.v).multiplyScalar(0.05).clampLength(0, 4))
    camera.up.copy(st.up)
    camera.lookAt(lookAt)
    const cam = camera as THREE.PerspectiveCamera
    const fov = 60 + Math.min(14, fly.speed * 0.04) + (boost && st.throttle > 0.5 ? 4 : 0)
    st.fov += (fov - st.fov) * (1 - Math.exp(-rawDt * 3))
    if (Math.abs(cam.fov - st.fov) > 0.01) {
      cam.fov = st.fov
      cam.updateProjectionMatrix()
    }
    // flown over from where the camera was (the rover, anywhere on the moon): one move, round the moon
    if (st.cam && st.cam.u < 1) {
      st.cam.u = Math.min(1, st.cam.u + rawDt / 2.2)
      const u = st.cam.u
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
      const f0 = t.b.copy(st.cam.p).sub(CENTRE)
      const f1 = t.c.copy(camera.position).sub(CENTRE)
      const r0 = f0.length(),
        r1 = f1.length()
      // (an arc over the ground between: up and over, not through the hills)
      const arc = Math.sin(Math.PI * e) * Math.min(60, f0.angleTo(f1) * PLANET_R * 0.35)
      f0.normalize()
      t.q2.setFromUnitVectors(f0, f1.normalize())
      t.c.copy(f0).applyQuaternion(t.q.identity().slerp(t.q2, e))
      camera.position.copy(CENTRE).addScaledVector(t.c, THREE.MathUtils.lerp(r0, r1, e) + arc)
      t.q.copy(camera.quaternion)
      camera.quaternion.copy(st.cam.q).slerp(t.q, e)
    }
    camera.updateMatrixWorld()
  }, -1)

  return (
    <>
      <group ref={group}>
        <primitive object={model} />
      </group>
      <primitive object={beacon.g} />
      <primitive object={padMarks} />
    </>
  )
}

/**
 * The rocket in the physics world (inside <Physics>, experience/Experience.tsx): a kinematic body following it, a
 * cylinder for the stack and a ball at each foot — the rover bumps into it instead of driving through.
 */
export function RocketCollider() {
  const body = useRef<RapierRigidBody>(null)
  useFrame(() => {
    const b = body.current
    if (!b || !rocketLive.p || !rocketLive.q) return
    b.setNextKinematicTranslation(rocketLive.p)
    b.setNextKinematicRotation(rocketLive.q)
  })
  const feet = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    return [Math.sin(a) * 5.6, 0.6, Math.cos(a) * 5.6] as [number, number, number]
  })
  return (
    // (parked far off until the rocket has a place: at the origin it stood in the rover at the start, and flung
    // it off the moon whenever the rocket took longer than the rover to load, seen 2026-12-12)
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[0, -1e5, 0]}>
      <CylinderCollider args={[14, R0 + 0.1]} position={[0, 16, 0]} />
      <CylinderCollider args={[1.8, R0 * 1.2]} position={[0, 3.6, 0]} />
      {feet.map((f, i) => (
        <BallCollider key={i} args={[0.9]} position={f} />
      ))}
    </RigidBody>
  )
}
