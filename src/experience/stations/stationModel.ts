import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { EARTH_DIR } from '../world/constants'
import { PERTURB_GLSL } from '../../shaders/common'
import { noiseUniforms, TNOISE_GLSL } from '../../shaders/noiseTextures'
import { PLANET_R } from '../terrain/heightfield'

/**
 * A station's model: the Relay Spire (redesigned 2026-12-10 at the owner's request; it was an Apollo ALSEP
 * instrument package with a holographic astronaut over it). An original design drawn from the hardware being
 * planned for the Artemis surface — NASA's vertical solar array towers (VSAT), the BEACON study's relay
 * tower (a 3GPP antenna and a laser terminal on top of a vertical array), and pads paved with sintered
 * regolith. In the station's own frame (metres; x east, y up, z south):
 *  - the pad: a low hexagon of sintered-regolith pavers, 3.2 m across the corners, chamfered at its edge,
 *    with marker lights at its corners;
 *  - the base: a hexagonal equipment cabinet (batteries, electronics) in white thermal paint, a gold
 *    insulation band, radiator fins on three sides and a lit status band all round;
 *  - the spire: a three-legged truss mast 7 m high, carrying three solar blades at 120° (whichever way the
 *    Sun stands, one faces it: on this little moon the sky turns as you drive);
 *  - the head: a relay drum with three flat-panel antennas, a laser-terminal telescope aimed at Earth, and
 *    the beacon on top;
 *  - the terminal: a slanted console on a post at the pad's edge, its screen lit, where the rover stops.
 * Every part of one material is merged into one geometry and the eight stations share it as instances
 * (Stations.tsx). The lights are their own instanced mesh, brightened as the rover nears (stationGlow.ts).
 */
export type StationFinish = 'foil' | 'white' | 'metal' | 'dark' | 'glass' | 'solar' | 'paver'
export const STATION_FINISHES: StationFinish[] = ['foil', 'white', 'metal', 'dark', 'glass', 'solar', 'paver']

const earthYaw = Math.atan2(-EARTH_DIR.z, EARTH_DIR.x)
const earthEl = Math.asin(EARTH_DIR.y)

/** The spire's dimensions, shared with the colliders, the beam and the beacon (Stations.tsx, SignalBeam.tsx). */
export const SPIRE = {
  padR: 3.2, // m: the pad's corner radius
  padH: 0.1,
  baseR: 0.85, // the cabinet's corner radius
  baseH: 1.15,
  mastTop: 6.6,
  headY: 6.9, // the relay drum's centre
  beaconY: 7.75,
  terminal: [0, 0, 2.55] as [number, number, number], // the console, at the pad's south edge
}

export function buildStationGeometry(): { geos: Record<StationFinish, THREE.BufferGeometry>; lights: THREE.BufferGeometry } {
  const parts: Record<StationFinish, THREE.BufferGeometry[]> = { foil: [], white: [], metal: [], dark: [], glass: [], solar: [], paver: [] }
  const glow: THREE.BufferGeometry[] = []
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    one = new THREE.Vector3(1, 1, 1)
  const place = (g: THREE.BufferGeometry, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], extra?: THREE.Matrix4) => {
    let geo = g.index ? g.toNonIndexed() : g
    if (geo !== g) g.dispose()
    geo.deleteAttribute('uv')
    geo.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(e.set(...rot)), one))
    if (extra) geo = geo.applyMatrix4(extra)
    return geo
  }
  const add = (f: StationFinish, g: THREE.BufferGeometry, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], extra?: THREE.Matrix4) => {
    parts[f].push(place(g, at, rot, extra))
  }
  const light = (g: THREE.BufferGeometry, at: [number, number, number], rot: [number, number, number] = [0, 0, 0], extra?: THREE.Matrix4) => {
    const geo = place(g, at, rot, extra)
    geo.deleteAttribute('normal')
    glow.push(geo)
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
  const S = SPIRE

  // ── The pad: a chamfered hexagon of pavers (the paver joints are drawn by its shader), sunk a little so
  // its edge meets uneven ground; a corner light at each of its six corners ──
  {
    const pts = [new THREE.Vector2(0.001, -0.25), new THREE.Vector2(S.padR + 0.12, -0.25), new THREE.Vector2(S.padR + 0.12, 0.0), new THREE.Vector2(S.padR, S.padH), new THREE.Vector2(0.001, S.padH)]
    add('paver', new THREE.LatheGeometry(pts, 6, Math.PI / 6), [0, 0, 0])
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 6 + (k / 6) * Math.PI * 2
      const x = Math.sin(a) * (S.padR - 0.18),
        z = Math.cos(a) * (S.padR - 0.18)
      add('dark', new THREE.CylinderGeometry(0.07, 0.08, 0.05, 12), [x, S.padH + 0.02, z])
      light(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), [x, S.padH + 0.05, z])
    }
  }

  // ── The base: a hexagonal cabinet ──
  const y0 = S.padH
  add('white', new THREE.CylinderGeometry(S.baseR, S.baseR + 0.05, S.baseH, 6), [0, y0 + S.baseH / 2, 0])
  add('foil', new THREE.CylinderGeometry(S.baseR + 0.03, S.baseR + 0.03, 0.22, 6), [0, y0 + 0.32, 0]) // insulation band
  add('dark', new THREE.CylinderGeometry(S.baseR - 0.12, S.baseR - 0.02, 0.12, 6), [0, y0 + S.baseH + 0.06, 0]) // the deck
  light(new THREE.CylinderGeometry(S.baseR + 0.012, S.baseR + 0.012, 0.045, 6, 1, true), [0, y0 + S.baseH - 0.16, 0]) // status band
  for (let k = 0; k < 3; k++) {
    // radiator fins on alternate faces
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6
    const r = S.baseR * Math.cos(Math.PI / 6) + 0.02
    for (let j = 0; j < 5; j++) {
      const off = (j - 2) * 0.12
      add('metal', new THREE.BoxGeometry(0.018, 0.5, 0.09), [Math.sin(a) * r + Math.cos(a) * off, y0 + 0.72, Math.cos(a) * r - Math.sin(a) * off], [0, a, 0])
    }
  }
  for (let k = 0; k < 3; k++) {
    // a hatch on the other faces, with a handle
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6 + Math.PI / 3
    const r = S.baseR * Math.cos(Math.PI / 6) + 0.01
    add('dark', new RoundedBoxGeometry(0.42, 0.5, 0.02, 2, 0.008), [Math.sin(a) * r, y0 + 0.74, Math.cos(a) * r], [0, a, 0])
    add('metal', new THREE.BoxGeometry(0.16, 0.025, 0.03), [Math.sin(a) * (r + 0.02), y0 + 0.86, Math.cos(a) * (r + 0.02)], [0, a, 0])
  }

  // ── The spire: a three-legged truss ──
  const legR = 0.2
  const mb = y0 + S.baseH + 0.12
  const leg = (k: number, y: number) => {
    const a = (k / 3) * Math.PI * 2
    const r = legR * (1 - 0.35 * ((y - mb) / (S.mastTop - mb))) // tapering as it rises
    return V(Math.sin(a) * r, y, Math.cos(a) * r)
  }
  for (let k = 0; k < 3; k++) strut('metal', leg(k, mb), leg(k, S.mastTop), 0.028)
  const bays = 9
  for (let b = 0; b < bays; b++) {
    const ya = mb + ((S.mastTop - mb) * b) / bays,
      yb = mb + ((S.mastTop - mb) * (b + 1)) / bays
    for (let k = 0; k < 3; k++) {
      strut('metal', leg(k, yb), leg((k + 1) % 3, yb), 0.011)
      strut('metal', leg(k, ya), leg((k + 1) % 3, yb), 0.008)
    }
  }
  // The solar blades: booms out from the mast at top and bottom, the blanket held between them.
  const bladeLo = mb + 0.55,
    bladeHi = S.mastTop - 0.4,
    bladeIn = 0.32,
    bladeOut = 1.32
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 3 // between the legs
    const d = V(Math.sin(a), 0, Math.cos(a))
    const at = (r: number, y: number) => V(d.x * r, y, d.z * r)
    strut('metal', at(0.05, bladeLo - 0.06), at(bladeOut + 0.06, bladeLo - 0.06), 0.022)
    strut('metal', at(0.05, bladeHi + 0.06), at(bladeOut + 0.06, bladeHi + 0.06), 0.022)
    strut('metal', at(bladeOut + 0.06, bladeLo - 0.06), at(bladeOut + 0.06, bladeHi + 0.06), 0.012)
    const w = bladeOut - bladeIn,
      h = bladeHi - bladeLo
    // (cells both sides: the blade is thin and lit from either side as the sky turns)
    add('solar', new THREE.BoxGeometry(w, h, 0.02), [d.x * (bladeIn + w / 2), (bladeLo + bladeHi) / 2, d.z * (bladeIn + w / 2)], [0, a - Math.PI / 2, 0])
  }

  // ── The head: the relay drum, its panel antennas, the laser terminal, the beacon's mast ──
  add('white', new THREE.CylinderGeometry(0.36, 0.36, 0.5, 24), [0, S.headY, 0])
  add('dark', new THREE.CylinderGeometry(0.38, 0.38, 0.06, 24), [0, S.headY - 0.28, 0])
  add('dark', new THREE.CylinderGeometry(0.3, 0.38, 0.08, 24), [0, S.headY + 0.29, 0])
  light(new THREE.CylinderGeometry(0.372, 0.372, 0.03, 24, 1, true), [0, S.headY + 0.08, 0])
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2
    add('dark', new RoundedBoxGeometry(0.26, 0.62, 0.05, 2, 0.012), [Math.sin(a) * 0.44, S.headY - 0.02, Math.cos(a) * 0.44], [0.12, a, 0], undefined)
  }
  {
    // the laser terminal: a short telescope on a fork, aimed at Earth
    const aim = new THREE.Matrix4()
      .makeTranslation(0, S.headY + 0.5, 0)
      .multiply(new THREE.Matrix4().makeRotationY(earthYaw))
      .multiply(new THREE.Matrix4().makeRotationZ(earthEl - Math.PI / 2))
    add('metal', new THREE.CylinderGeometry(0.11, 0.11, 0.42, 20), [0, 0.05, 0], [0, 0, 0], aim)
    add('glass', new THREE.CylinderGeometry(0.085, 0.085, 0.01, 20), [0, 0.265, 0], [0, 0, 0], aim)
    add('dark', new THREE.CylinderGeometry(0.125, 0.125, 0.06, 20), [0, -0.12, 0], [0, 0, 0], aim)
    add('metal', new THREE.BoxGeometry(0.04, 0.3, 0.3), [0, S.headY + 0.42, 0])
  }
  add('metal', new THREE.CylinderGeometry(0.012, 0.016, S.beaconY - S.headY - 0.3, 8), [0.22, (S.beaconY + S.headY + 0.3) / 2, -0.1])

  // ── The terminal: a slanted console on a post, facing south (out over the pad's edge) ──
  {
    const [tx, , tz] = S.terminal
    add('metal', new THREE.CylinderGeometry(0.06, 0.08, 0.95, 12), [tx, y0 + 0.475, tz])
    add('dark', new THREE.CylinderGeometry(0.2, 0.24, 0.06, 16), [tx, y0 + 0.03, tz])
    add('white', new RoundedBoxGeometry(0.66, 0.44, 0.12, 3, 0.03), [tx, y0 + 1.06, tz + 0.02], [-0.75, 0, 0])
    light(new THREE.PlaneGeometry(0.52, 0.3), [tx, y0 + 1.06 + 0.05 * Math.sin(0.75), tz + 0.02 + 0.062 * Math.cos(0.75)], [-0.75, 0, 0])
    // a cable from the console to the cabinet, laid on the pad
    strut('dark', V(tx, y0 + 0.02, tz - 0.2), V(0, y0 + 0.02, S.baseR * 0.86), 0.02)
  }

  const geos = {} as Record<StationFinish, THREE.BufferGeometry>
  for (const f of STATION_FINISHES) {
    geos[f] = mergeGeometries(parts[f], false)!
    for (const g of parts[f]) g.dispose()
  }
  const lights = mergeGeometries(glow, false)!
  for (const g of glow) g.dispose()
  return { geos, lights }
}

const SPECS: Record<StationFinish, { color: string; roughness: number; metalness: number; side?: THREE.Side }> = {
  // (Under a black sky a fully metallic surface has almost nothing to reflect: the foil and the dark
  // parts keep a share of diffuse colour so they read as gold and as anodised grey, not brown and black.)
  foil: { color: '#d8a640', roughness: 0.38, metalness: 0.7 },
  white: { color: '#e9e7e1', roughness: 0.5, metalness: 0 },
  metal: { color: '#c3c7cc', roughness: 0.32, metalness: 0.85 },
  dark: { color: '#4a4d54', roughness: 0.5, metalness: 0.3 },
  glass: { color: '#3a4458', roughness: 0.08, metalness: 0.6 },
  solar: { color: '#1c2a4a', roughness: 0.22, metalness: 0.55 },
  paver: { color: '#8d8a84', roughness: 0.92, metalness: 0 },
}

/**
 * Materials: three's physically based one, with (in the station's own coordinates, so it's the same on
 * every station) crinkles in the foil, the solar cells' grid, the pad's hexagonal pavers, and regolith
 * settled on every upward face (the local up: from the moon's centre).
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
      const pattern =
        f === 'solar'
          ? `// The cells: a grid of dark-blue squares, thin silver busbars between them.
{ vec2 c = vec2(length(vSP.xz), vSP.y); vec2 g = abs(fract(c * vec2(7.0, 5.0)) - 0.5);
  float fw = fwidth(c.y) * 6.0;
  float bus = smoothstep(0.47 - fw, 0.47, max(g.x, g.y)) * (1.0 - smoothstep(0.02, 0.06, fw)); // (faded with distance: no moiré)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.45, 0.5), bus * 0.6); }`
          : f === 'paver'
            ? `// Hexagonal sintered-regolith pavers (0.5 m), dark joints between them, each a slightly different tone.
{ vec2 p = vSP.xz * 2.3; vec2 r = vec2(1.0, 1.7320508); vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h, b = mod(p - h, r) - h; vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  vec2 id = p - gv; vec2 ga = abs(gv); float d = max(dot(ga, normalize(vec2(1.0, 1.7320508))), ga.x);
  float joint = smoothstep(0.44, 0.48, d);
  float tone = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
  diffuseColor.rgb *= (0.88 + 0.16 * tone) * (1.0 - 0.32 * joint) * (vSP.y > 0.05 ? 1.0 : 0.82); }`
            : f === 'glass'
              ? `diffuseColor.rgb *= 0.8;`
              : ''
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vSP;\nvarying vec3 vSW;\nvarying vec3 vSN;\n${TNOISE_GLSL}\n${PERTURB_GLSL}`)
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
${pattern}
// Regolith settled on the upward faces, a little everywhere.
float sDust = smoothstep(0.45, 0.95, dot(normalize(vSN), normalize(vSW + vec3(0.0, ${PLANET_R.toFixed(3)}, 0.0))));
float sBlot = tnoise3(vSW * 7.0) * 0.6 + tnoise3(vSW * 23.0) * 0.4;
float sAmt = clamp(sDust * (0.25 + 0.5 * sBlot) + 0.05, 0.0, 0.8) * ${f === 'glass' || f === 'solar' ? '0.3' : f === 'paver' ? '0.45' : '1.0'};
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
    m.customProgramCacheKey = () => `station-${f}-v4`
    out[f] = m
  }
  return out
}
