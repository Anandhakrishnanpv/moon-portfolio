import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BallCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { NOISE_GLSL } from '../../shaders/common'
import { cinema } from '../world/cinema'
import { CENTRE } from '../world/planet'
import type { RoverPose } from '../rover/RoverVehicle'
import { chartPoint, EAST, NORTH, POLE, R_CEIL, R_IN, RINGS, ROADS, type Road } from './plan'
import { axial, buildThroat, SHAFT_R } from './throat'
import { hollowZone } from './zone'

/**
 * The Hollow Moon's inside (docs/HOLLOW-MOON.md, inner/plan.ts): the Throat down from the research hall,
 * the crust's underside as a ceiling, the inner world's ground, the Arrival Plaza and the roads. Built at
 * load (shaders compiled behind the loader), drawn only while the player is inside.
 */
const C = CENTRE
const pole = new THREE.Vector3(...POLE),
  north = new THREE.Vector3(...NORTH),
  east = new THREE.Vector3(...EAST)
const chartUniforms = {
  uPole: { value: pole },
  uNorth: { value: north },
  uEast: { value: east },
  uCentre: { value: C.clone() },
}
const CHART_GLSL = /* glsl */ `
uniform vec3 uPole, uNorth, uEast, uCentre;
// (rho m over the inner ground from the plaza, theta rad clockwise from north)
vec2 chartOf(vec3 w) {
  vec3 d = normalize(w - uCentre);
  float rho = acos(clamp(dot(d, uPole), -1.0, 1.0)) * ${R_IN.toFixed(1)};
  float th = atan(dot(d, uEast), dot(d, uNorth));
  return vec2(rho, th);
}`

/** The inner ground: black stone laid in courses round the plaza and along its bearings, seams lit. */
function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.74, metalness: 0.12 })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, chartUniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\n' + NOISE_GLSL + CHART_GLSL)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 ch = chartOf(vW);
float circ = ch.x * 6.2831853 * max(sin(ch.x / ${R_IN.toFixed(1)}), 0.02); // the ring's length here (for even blocks)
vec2 g = vec2(ch.x / 6.0, ch.y / 6.2831853 * circ / 9.0);
vec2 f = fract(g), c = floor(g);
float slab = hash12(c);
diffuseColor.rgb *= 0.72 + 0.35 * slab + 0.25 * (vnoise3(vW * 0.35) - 0.5);
// dust gathered in the joints
float joint = 1.0 - smoothstep(0.0, 0.04, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
diffuseColor.rgb *= 1.0 - 0.45 * joint;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
// Lines of light in a few of the joints: the planned city's grid, radiating from the plaza (fading out
// with distance from it, as the city thins — and ending at the Rift).
float ring = smoothstep(0.955, 0.985, abs(fract(ch.x / 24.0) - 0.5) * 2.0);
float spoke = smoothstep(0.93, 0.975, abs(fract(ch.y / 6.2831853 * 24.0) - 0.5) * 2.0) * step(8.0, ch.x);
float live = step(0.62, hash12(floor(vec2(ch.x / 24.0, ch.y * 4.0))));
float k = max(ring, spoke) * live * (1.0 - smoothstep(60.0, ${RINGS.rift[0].toFixed(1)}, ch.x));
totalEmissiveRadiance += vec3(0.18, 0.75, 1.0) * k * 0.9;`,
      )
  }
  m.customProgramCacheKey = () => 'inner-ground-2'
  return m
}

/** The crust's underside: black rock, a few far lights, open where the Throat comes through. */
function ceilingMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...chartUniforms, uHole: { value: Math.cos((SHAFT_R + 0.5) / R_CEIL) } },
    vertexShader: /* glsl */ `varying vec3 vW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */ `
varying vec3 vW; uniform float uHole;
${NOISE_GLSL}
${CHART_GLSL}
void main() {
  vec3 d = normalize(vW - uCentre);
  if (dot(d, uPole) > uHole) discard;
  float n = vnoise3(vW * 0.08) * 0.6 + vnoise3(vW * 0.4) * 0.4;
  vec3 col = vec3(0.014, 0.016, 0.02) * (0.5 + n);
  // a few far lights in the rock overhead: cold points, some in rows (something up there was built)
  vec3 q = vW * 0.25;
  vec3 cell = floor(q);
  float h = hash13(cell);
  float pt = step(0.985, h) * (1.0 - smoothstep(0.02, 0.18, length(fract(q) - 0.5)));
  col += vec3(0.4, 0.8, 1.0) * pt * 1.4;
  gl_FragColor = vec4(col, 1.0);
}`,
    side: THREE.BackSide,
  })
}

/** A road as a band on the inner ground (chart path or ring), with lines of light at its edges. */
function roadGeometry(r: Road) {
  const pts: [number, number][] = []
  if (r.ring !== undefined) for (let t = 0; t <= 360; t += 1.5) pts.push([r.ring, t])
  else if (r.path && r.path.length > 1)
    for (let k = 0; k < r.path.length - 1; k++) {
      const [a, b] = [r.path[k], r.path[k + 1]]
      const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], ((b[1] - a[1]) * Math.PI) / 180 * 100) / 2))
      for (let i = 0; i <= n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
    }
  if (pts.length < 2) return null
  const pos: number[] = [],
    edge: number[] = [],
    idx: number[] = []
  const P = (rho: number, th: number, lift: number) => new THREE.Vector3(...chartPoint(rho, th, lift))
  for (let i = 0; i < pts.length; i++) {
    const [rho, th] = pts[i]
    const [rho2, th2] = pts[Math.min(pts.length - 1, i + 1)]
    const [rho1, th1] = pts[Math.max(0, i - 1)]
    const c = P(rho, th, 0.05)
    const along = P(rho2, th2, 0.05).sub(P(rho1, th1, 0.05))
    const up = c.clone().sub(C).normalize()
    const side = new THREE.Vector3().crossVectors(along, up).normalize()
    for (const s of [-1, -0.92, 0.92, 1]) {
      const p = c.clone().addScaledVector(side, (s * r.w) / 2)
      pos.push(p.x, p.y, p.z)
      edge.push(Math.abs(s) > 0.95 ? 1 : 0)
    }
  }
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = 0; j < 3; j++) {
      const a = i * 4 + j,
        b = a + 1,
        c = a + 4,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const ROAD_LIGHT: Partial<Record<Road['kind'], string>> = {
  boulevard: '#bfe9ff',
  ring: '#5af2ff',
  research: '#5af2ff',
  residential: '#ffcf8a',
  industrial: '#ffb347',
  military: '#ff4a4a',
  evacuation: '#ffb347',
  bridge: '#5af2ff',
  hidden: '#000000',
}

export function InnerWorld({ pose }: { pose: React.RefObject<RoverPose> }) {
  const throat = useMemo(buildThroat, [])
  const mats = useMemo(() => {
    const rock = new THREE.MeshStandardMaterial({ color: 0x3a3c41, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide })
    const deck = new THREE.MeshStandardMaterial({ color: 0x454c54, roughness: 0.55, metalness: 0.35 })
    const stone = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.6, metalness: 0.2 })
    const metal = new THREE.MeshStandardMaterial({ color: 0x353c42, roughness: 0.45, metalness: 0.7 })
    const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.5, 2.0), toneMapped: false, side: THREE.DoubleSide })
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.1, 0.35), toneMapped: false })
    const ground = groundMaterial()
    const ceiling = ceilingMaterial()
    const road = new THREE.MeshStandardMaterial({ color: 0x1d2125, roughness: 0.42, metalness: 0.55, vertexColors: false })
    road.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aEdge; attribute vec3 aLight; varying float vEdge; varying vec3 vLight;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vLight = aLight;')
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vEdge; varying vec3 vLight;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLight * smoothstep(0.3, 1.0, vEdge) * 0.9;')
    }
    road.customProgramCacheKey = () => 'inner-road-1'
    return { rock, deck, stone, metal, cyan, amber, ground, ceiling, road }
  }, [])
  const roads = useMemo(() => {
    const list: THREE.BufferGeometry[] = []
    for (const r of ROADS) {
      if (!r.drivable) continue
      if (r.kind === 'bridge' || r.key === 'ring-deep' || r.key === 'deep-in' || r.kind === 'hidden') continue // (the Rift and the Deep: phase 5)
      const g = roadGeometry(r)
      if (!g) continue
      const col = new THREE.Color(ROAD_LIGHT[r.kind] ?? '#5af2ff')
      const n = g.getAttribute('position').count
      const light = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) col.toArray(light, i * 3)
      g.setAttribute('aLight', new THREE.BufferAttribute(light, 3))
      list.push(g)
    }
    return list
  }, [])
  // The Arrival Plaza: a disc of dark stone round the pillar's foot, rings of light set in it.
  const plaza = useMemo(() => {
    const rows: number[] = [],
      idx: number[] = []
    const RS = 28,
      TS = 96
    for (let i = 0; i <= RS; i++)
      for (let j = 0; j < TS; j++) {
        const p = chartPoint((i / RS) * RINGS.plaza, (j / TS) * 360, 0.06)
        rows.push(...p)
      }
    for (let i = 0; i < RS; i++)
      for (let j = 0; j < TS; j++) {
        const a = i * TS + j,
          b = i * TS + ((j + 1) % TS),
          c = a + TS,
          d = b + TS
        idx.push(a, c, b, b, c, d)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    const rings: THREE.BufferGeometry[] = []
    for (const rr of [10, 16, 22, 27.4]) {
      const pos: number[] = [],
        id: number[] = []
      for (let j = 0; j <= 128; j++) {
        pos.push(...chartPoint(rr - 0.12, (j / 128) * 360, 0.09), ...chartPoint(rr + 0.12, (j / 128) * 360, 0.09))
        if (j < 128) id.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3)
      }
      const rg = new THREE.BufferGeometry()
      rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      rg.setIndex(id)
      rings.push(rg)
    }
    return { disc: g, rings }
  }, [])
  const ceilingGeo = useMemo(() => new THREE.SphereGeometry(R_CEIL, 160, 96).translate(C.x, C.y, C.z), [])
  const groundGeo = useMemo(() => new THREE.SphereGeometry(R_IN, 360, 180).translate(C.x, C.y, C.z), [])
  const collider = useMemo(() => {
    const pos = throat.collider.getAttribute('position').array as Float32Array
    const idx = new Uint32Array(pos.length / 3)
    for (let i = 0; i < idx.length; i++) idx[i] = i
    return { pos: new Float32Array(pos), idx }
  }, [throat])
  useEffect(
    () => () => {
      for (const g of [throat.deck, throat.rock, throat.stone, throat.metal, throat.cyan, throat.amber, throat.collider, ceilingGeo, groundGeo, plaza.disc, ...plaza.rings, ...roads]) g.dispose()
      for (const m of Object.values(mats)) m.dispose()
    },
    [throat, mats, ceilingGeo, groundGeo, plaza, roads],
  )
  const root = useRef<THREE.Group>(null)
  const born = useRef(0)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as { __inner?: unknown }).__inner = { throat, zone: hollowZone, axial }
  }, [throat])

  useFrame((_, dt) => {
    born.current += dt
    const P = pose.current
    const z = P.ready ? hollowZone(P.position) : { inside: 0, open: 0 }
    cinema.inner = z.inside
    cinema.innerOpen += (z.open - cinema.innerOpen) * (1 - Math.exp(-dt * 1.5))
    // (drawn for the first frames so its shaders compile behind the loader; then only when inside or near)
    if (root.current) root.current.visible = born.current < 3 || z.inside > 0 || cinema.cave > 0.02
  })

  return (
    <group ref={root}>
      <mesh geometry={throat.rock} material={mats.rock} receiveShadow />
      <mesh geometry={throat.deck} material={mats.deck} receiveShadow />
      <mesh geometry={throat.stone} material={mats.stone} />
      <mesh geometry={throat.metal} material={mats.metal} />
      <mesh geometry={throat.cyan} material={mats.cyan} />
      <mesh geometry={throat.amber} material={mats.amber} />
      <mesh geometry={ceilingGeo} material={mats.ceiling} />
      <mesh geometry={groundGeo} material={mats.ground} receiveShadow />
      <mesh geometry={plaza.disc} material={mats.stone} receiveShadow />
      {plaza.rings.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.cyan} />
      ))}
      {roads.map((g, i) => (
        <mesh key={'r' + i} geometry={g} material={mats.road} receiveShadow />
      ))}
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[collider.pos, collider.idx]} />
      </RigidBody>
      <RigidBody type="fixed" colliders={false} position={C.toArray()}>
        <BallCollider args={[R_IN]} />
      </RigidBody>
    </group>
  )
}
