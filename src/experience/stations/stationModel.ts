import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { EARTH_DIR } from '../world/constants'
import { PERTURB_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { PLANET_R } from '../terrain/heightfield'

/**
 * A station's model: a lunar surface instrument package in the manner of Apollo's ALSEP, the experiments
 * the astronauts set out beside the lander. In the station's own frame (metres; x east, y up, z south):
 *  - the central station: a legged pallet wrapped in a gold-foil thermal blanket, a white electronics box
 *    with radiator slats and a connector panel, and its sunshield on four posts above it;
 *  - the antenna mast with a parabolic dish and feed horn, aimed at Earth (Earth stands still in this sky);
 *  - an RTG (the radioisotope power source) with its cooling fins, joined to the station by a flat ribbon
 *    cable laid on the ground;
 *  - a laser retroreflector array tilted towards Earth, its face a grid of reflector cells;
 *  - a seismometer under its foil skirt, on its own cable.
 * Bevelled where it shows, shaded with crinkled foil, dust settled on every upward face. Every part of
 * one material is merged into one geometry, and the eight stations share it as instances (Stations.tsx):
 * six draw calls for all of them.
 */
export type StationFinish = 'foil' | 'white' | 'metal' | 'dark' | 'glass'
export const STATION_FINISHES: StationFinish[] = ['foil', 'white', 'metal', 'dark', 'glass']

const earthYaw = Math.atan2(-EARTH_DIR.z, EARTH_DIR.x)
const earthEl = Math.asin(EARTH_DIR.y)

export function buildStationGeometry(): Record<StationFinish, THREE.BufferGeometry> {
  const parts: Record<StationFinish, THREE.BufferGeometry[]> = { foil: [], white: [], metal: [], dark: [], glass: [] }
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    one = new THREE.Vector3(1, 1, 1)
  const add = (f: StationFinish, g: THREE.BufferGeometry, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], extra?: THREE.Matrix4) => {
    let geo = g.index ? g.toNonIndexed() : g
    if (geo !== g) g.dispose()
    geo.deleteAttribute('uv')
    geo.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...rot)), one))
    if (extra) geo = geo.applyMatrix4(extra)
    parts[f].push(geo)
  }
  /** A round bar from a to b. */
  const strut = (f: StationFinish, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const d = b.clone().sub(a)
    const g = new THREE.CylinderGeometry(r, r, d.length(), 8)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()))
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    add(f, g, [0, 0, 0])
  }
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

  // ── The central station ──
  for (const [x, z] of [
    [0.52, 0.38],
    [-0.52, 0.38],
    [0.52, -0.38],
    [-0.52, -0.38],
  ]) {
    add('metal', new THREE.CylinderGeometry(0.022, 0.026, 0.13, 10), [x, 0.065, z])
    add('metal', new THREE.CylinderGeometry(0.065, 0.07, 0.014, 16), [x, 0.007, z]) // foot pads
  }
  add('foil', new RoundedBoxGeometry(1.2, 0.3, 0.9, 3, 0.035), [0, 0.27, 0]) // the thermal blanket
  add('white', new RoundedBoxGeometry(0.72, 0.4, 0.58, 3, 0.025), [0.1, 0.62, -0.05]) // electronics
  for (let k = 0; k < 7; k++) add('metal', new THREE.BoxGeometry(0.64, 0.012, 0.028), [0.1, 0.826, -0.05 - 0.225 + k * 0.075]) // radiator slats
  add('dark', new RoundedBoxGeometry(0.3, 0.13, 0.02, 2, 0.006), [0.1, 0.58, 0.24]) // connector panel
  for (let k = 0; k < 3; k++) add('metal', new THREE.CylinderGeometry(0.018, 0.018, 0.03, 12), [0.0 + k * 0.1, 0.58, 0.255], [Math.PI / 2, 0, 0])
  // The sunshield, on four posts.
  add('white', new RoundedBoxGeometry(1.0, 0.022, 0.8, 2, 0.008), [0.1, 1.09, -0.05])
  for (const [x, z] of [
    [0.1 + 0.4, -0.05 + 0.3],
    [0.1 - 0.4, -0.05 + 0.3],
    [0.1 + 0.4, -0.05 - 0.3],
    [0.1 - 0.4, -0.05 - 0.3],
  ])
    add('metal', new THREE.CylinderGeometry(0.01, 0.01, 0.26, 8), [x, 0.95, z])

  // ── The antenna mast, its dish aimed at Earth ──
  add('metal', new THREE.CylinderGeometry(0.024, 0.03, 2.4, 12), [-0.45, 1.2, 0.35])
  add('dark', new THREE.CylinderGeometry(0.05, 0.05, 0.09, 14), [-0.45, 0.47, 0.35]) // clamp
  strut('metal', V(-0.45, 0.95, 0.35), V(-0.56, 0.42, 0.42), 0.009)
  strut('metal', V(-0.45, 0.95, 0.35), V(-0.36, 0.42, 0.44), 0.009)
  {
    // A parabolic dish (focal length 0.12 m), its axis turned to Earth: the same turn as the old dish.
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 10; i++) {
      const r = (i / 10) * 0.27
      pts.push(new THREE.Vector2(Math.max(0.004, r), (r * r) / (4 * 0.12)))
    }
    const aim = new THREE.Matrix4()
      .makeTranslation(-0.45, 2.25, 0.35)
      .multiply(new THREE.Matrix4().makeRotationY(earthYaw))
      .multiply(new THREE.Matrix4().makeTranslation(0.06, 0, 0))
      .multiply(new THREE.Matrix4().makeRotationZ(earthEl - Math.PI / 2))
    add('white', new THREE.LatheGeometry(pts, 32), [0, 0, 0], [0, 0, 0], aim)
    add('metal', new THREE.CylinderGeometry(0.012, 0.016, 0.12, 8), [0, 0.06, 0], [0, 0, 0], aim) // feed
    add('dark', new THREE.CylinderGeometry(0.03, 0.022, 0.035, 12), [0, 0.125, 0], [0, 0, 0], aim) // horn
  }

  // ── The RTG: a finned power source on a small stand, and its ribbon cable to the station ──
  const rtg = V(-1.25, 0, -0.55)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    strut('metal', V(rtg.x + Math.cos(a) * 0.05, 0.12, rtg.z + Math.sin(a) * 0.05), V(rtg.x + Math.cos(a) * 0.17, 0.005, rtg.z + Math.sin(a) * 0.17), 0.01)
  }
  add('dark', new THREE.CylinderGeometry(0.1, 0.1, 0.46, 20), [rtg.x, 0.36, rtg.z])
  add('metal', new THREE.CylinderGeometry(0.075, 0.1, 0.04, 20), [rtg.x, 0.61, rtg.z])
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    add('dark', new THREE.BoxGeometry(0.15, 0.42, 0.012), [rtg.x + Math.cos(a) * 0.17, 0.36, rtg.z + Math.sin(a) * 0.17], [0, -a, 0])
  }
  const ribbon = (from: THREE.Vector3, to: THREE.Vector3, bend: number) => {
    const n = 18
    const side = V(-(to.z - from.z), 0, to.x - from.x).normalize()
    let prev = from.clone()
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const p = from
        .clone()
        .lerp(to, t)
        .addScaledVector(side, Math.sin(t * Math.PI) * bend + Math.sin(t * 9) * 0.02)
      p.y = 0.006
      const d = p.clone().sub(prev)
      const g = new THREE.BoxGeometry(d.length() + 0.004, 0.004, 0.045)
      g.rotateY(-Math.atan2(d.z, d.x))
      g.translate((p.x + prev.x) / 2, 0.006, (p.z + prev.z) / 2)
      add('metal', g, [0, 0, 0])
      prev = p
    }
  }
  ribbon(V(rtg.x + 0.16, 0, rtg.z + 0.05), V(-0.55, 0, -0.28), 0.18)

  // ── The laser retroreflector, tilted to Earth ──
  {
    const at = V(0.3, 0, -1.25)
    const aim = new THREE.Matrix4()
      .makeTranslation(at.x, 0.3, at.z)
      .multiply(new THREE.Matrix4().makeRotationY(earthYaw - Math.PI / 2))
      .multiply(new THREE.Matrix4().makeRotationX(-(Math.PI / 2 - earthEl)))
    add('dark', new RoundedBoxGeometry(0.48, 0.05, 0.48, 2, 0.01), [0, 0, 0], [0, 0, 0], aim)
    add('glass', new THREE.BoxGeometry(0.42, 0.012, 0.42), [0, 0.027, 0], [0, 0, 0], aim)
    strut('metal', V(at.x - 0.18, 0.005, at.z), V(at.x - 0.12, 0.28, at.z), 0.012)
    strut('metal', V(at.x + 0.18, 0.005, at.z), V(at.x + 0.12, 0.28, at.z), 0.012)
  }

  // ── The seismometer under its foil skirt, cabled to the station ──
  {
    const at = V(1.1, 0, -1.05)
    add('foil', new THREE.CylinderGeometry(0.12, 0.34, 0.07, 28, 1, true), [at.x, 0.035, at.z]) // skirt
    add('metal', new THREE.CylinderGeometry(0.11, 0.12, 0.2, 24), [at.x, 0.13, at.z])
    add('white', new THREE.SphereGeometry(0.11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), [at.x, 0.23, at.z])
    ribbon(V(at.x - 0.2, 0, at.z + 0.12), V(0.45, 0, -0.42), -0.12)
  }

  const out = {} as Record<StationFinish, THREE.BufferGeometry>
  for (const f of STATION_FINISHES) {
    out[f] = mergeGeometries(parts[f], false)!
    for (const g of parts[f]) g.dispose()
  }
  return out
}

const SPECS: Record<StationFinish, { color: string; roughness: number; metalness: number; side?: THREE.Side }> = {
  // (Under a black sky a fully metallic surface has almost nothing to reflect: the foil and the dark
  // parts keep a share of diffuse colour so they read as gold and as anodised grey, not brown and black.)
  foil: { color: '#d8a640', roughness: 0.38, metalness: 0.7 },
  white: { color: '#e6e4de', roughness: 0.55, metalness: 0, side: THREE.DoubleSide },
  metal: { color: '#c3c7cc', roughness: 0.32, metalness: 0.85 },
  dark: { color: '#55585f', roughness: 0.5, metalness: 0.3 },
  glass: { color: '#3a4458', roughness: 0.08, metalness: 0.6 },
}

/**
 * Materials: three's physically based one, with (in the station's own coordinates, so it's the same on
 * every station) crinkles in the foil, the retroreflector's grid of cells, and regolith settled on every
 * upward face (the local up: from the moon's centre).
 */
export function createStationMaterials(): Record<StationFinish, THREE.MeshStandardMaterial> {
  const out = {} as Record<StationFinish, THREE.MeshStandardMaterial>
  for (const f of STATION_FINISHES) {
    const s = SPECS[f]
    const m = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.roughness, metalness: s.metalness, side: s.side ?? THREE.FrontSide })
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, noiseUniforms)
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSP;\nvarying vec3 vSW;\nvarying vec3 vSN;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vSP = position;
#ifdef USE_INSTANCING
vSW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
vSN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
#else
vSW = (modelMatrix * vec4(position, 1.0)).xyz;
vSN = normalize(mat3(modelMatrix) * normal);
#endif`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vSP;\nvarying vec3 vSW;\nvarying vec3 vSN;\n${TNOISE_GLSL}\n${PERTURB_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
${
  f === 'glass'
    ? `// The retroreflector's cells: a grid of corner cubes, dark seams between them.
{ vec2 g = abs(fract(vSP.xz * 21.0) - 0.5); diffuseColor.rgb *= 0.55 + 0.45 * smoothstep(0.38, 0.46, 1.0 - max(g.x, g.y) * 2.0 + 0.4); }`
    : ''
}
// Regolith settled on the upward faces, a little everywhere.
float sDust = smoothstep(0.45, 0.95, dot(normalize(vSN), normalize(vSW + vec3(0.0, ${PLANET_R.toFixed(3)}, 0.0))));
float sBlot = tnoise3(vSW * 7.0) * 0.6 + tnoise3(vSW * 23.0) * 0.4;
float sAmt = clamp(sDust * (0.25 + 0.5 * sBlot) + 0.05, 0.0, 0.8) * ${f === 'glass' ? '0.4' : '1.0'};
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.295, 0.285), sAmt);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 1.0, sAmt);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
metalnessFactor = mix(metalnessFactor, 0.0, sAmt);`,
        )
      if (f === 'foil')
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
// Crinkled foil: the blanket's creases, faded before they'd shimmer.
{
  float fw = length(fwidth(vSW));
  float h = (tnoise3(vSP * 16.0) * 0.65 + tnoise3(vSP * 47.0) * 0.35) * 0.006 * (1.0 - smoothstep(0.004, 0.02, fw));
  normal = perturbNormalH(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)), faceDirection);
}`,
        )
    }
    m.customProgramCacheKey = () => `station-${f}-v2`
    out[f] = m
  }
  return out
}
