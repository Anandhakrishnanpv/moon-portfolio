import * as THREE from 'three'
import { ALIEN_GLOW } from './cinema'
import { NOISE_GLSL } from '../../shaders/common'

/**
 * What the chamber holds: the evidence for the old story that something watches Earth from the Moon.
 *  - A hologram of Earth, turning slowly over a black obelisk that projects it: continents drawn in the
 *    alien light, scan lines climbing it, two rings and a small Moon going round it.
 *  - On the end wall, a mural cut in the rock: eight discs, Earth's phases as seen from here, in order,
 *    their lit parts glowing faintly — a record kept over a month, and how many months.
 *  - On the floor, something of ours they took: a small Earth probe, its gold foil crumpled, its dish
 *    bent, a solar panel snapped off beside it.
 * Everything here is visible from the first visit, before anything lands: they were here long before.
 */
export type Place = { p: THREE.Vector3; up: THREE.Vector3; along: THREE.Vector3; side: THREE.Vector3 }

const AG = ALIEN_GLOW
/** x across, y up, z back down the passage (toward whoever comes in): a right-handed frame. */
const basis = (f: Place) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.side, f.up, new THREE.Vector3().crossVectors(f.side, f.up)))

export function buildEvidence(
  chamber: Place,
  end: Place,
  endDepth: number,
  probe: Place,
  earthMap: THREE.Texture,
  holoScale = 1,
  holoSide = -2.9,
  muralScale = 1,
  muralLift = 0,
) {
  const root = new THREE.Group()
  const geos: THREE.BufferGeometry[] = []
  const mats: THREE.Material[] = []
  const keep = <T extends THREE.BufferGeometry>(g: T) => (geos.push(g), g)
  const keepM = <T extends THREE.Material>(m: T) => (mats.push(m), m)
  const uT = { value: 0 }

  // ── The obelisk and the hologram over it (against the chamber's left wall, clear of the way through) ──
  const holo = new THREE.Group()
  holo.position.copy(chamber.p).addScaledVector(chamber.side, holoSide)
  holo.quaternion.copy(basis(chamber))
  holo.scale.setScalar(holoScale)
  root.add(holo)
  const basalt = keepM(new THREE.MeshStandardMaterial({ color: 0x07090a, roughness: 0.18, metalness: 0.4 }))
  const ob = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.16, 0.34, 1.25, 4, 1)), basalt)
  ob.position.y = 0.62
  ob.rotation.y = Math.PI / 4
  ob.castShadow = true
  holo.add(ob)
  const inlay = keepM(new THREE.MeshBasicMaterial({ color: AG.clone().multiplyScalar(0.9), toneMapped: false }))
  for (let i = 0; i < 5; i++) {
    // Thin lines of light cut down its faces.
    const l = new THREE.Mesh(keep(new THREE.BoxGeometry(0.012, 0.75 - i * 0.08, 0.012)), inlay)
    const a = (i / 5) * Math.PI * 2
    l.position.set(Math.cos(a) * 0.24, 0.55, Math.sin(a) * 0.24)
    holo.add(l)
  }
  // The projection: a faint cone from the obelisk's tip up to the globe.
  const cone = new THREE.Mesh(
    keep(new THREE.ConeGeometry(0.62, 0.75, 32, 1, true).translate(0, 0.375, 0).rotateX(Math.PI)),
    keepM(
      new THREE.ShaderMaterial({
        vertexShader: `varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec3 vN; varying vec3 vV; void main() { float c = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); gl_FragColor = vec4(vec3(${AG.r}, ${AG.g}, ${AG.b}) * c * 0.06, 1.0); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    ),
  )
  cone.position.y = 2.0
  holo.add(cone)
  // The globe: continents from the day map's brightness, in the alien light; scan lines; a rim.
  const globeMat = keepM(
    new THREE.ShaderMaterial({
      uniforms: { uMap: { value: earthMap }, uT },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
void main() { vUv = uv; vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uT; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  float land = smoothstep(0.02, 0.08, c.r + c.g - c.b * 1.4);
  float edge = abs(dot(normalize(vN), normalize(vV)));
  float rim = pow(1.0 - edge, 2.0);
  float scan = 0.55 + 0.45 * sin(vY * 90.0 - uT * 6.0);
  float sweep = smoothstep(0.08, 0.0, abs(fract(vY * 0.6 - uT * 0.25) - 0.5));
  float grid = max(smoothstep(0.985, 1.0, abs(sin(vUv.x * 3.14159 * 24.0))), smoothstep(0.98, 1.0, abs(sin(vUv.y * 3.14159 * 12.0))));
  float k = land * (0.55 + 0.45 * scan) + rim * 0.8 + grid * 0.18 + sweep * 0.5;
  gl_FragColor = vec4(vec3(${AG.r}, ${AG.g}, ${AG.b}) * k * (0.85 + 0.15 * sin(uT * 13.0)) * 0.9, 1.0);
}`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  const globe = new THREE.Mesh(keep(new THREE.SphereGeometry(0.62, 64, 32)), globeMat)
  globe.position.y = 2.05
  globe.rotation.z = 0.41 // (its axis tilted, as Earth's)
  holo.add(globe)
  const ringMat = keepM(
    new THREE.MeshBasicMaterial({
      color: AG.clone().multiplyScalar(0.55),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  const rings = [0.86, 1.02].map((r, i) => {
    const m = new THREE.Mesh(keep(new THREE.TorusGeometry(r, 0.006, 6, 128)), ringMat)
    m.position.y = 2.05
    m.rotation.set(Math.PI / 2 + (i ? 0.35 : -0.2), 0, i ? 0.3 : -0.15)
    holo.add(m)
    return m
  })
  const moon = new THREE.Mesh(keep(new THREE.SphereGeometry(0.06, 16, 12)), ringMat)
  holo.add(moon)

  // ── The mural of phases on the end wall ──
  const mural = new THREE.Mesh(
    keep(new THREE.PlaneGeometry(4.2, 0.75)),
    keepM(
      new THREE.ShaderMaterial({
        uniforms: { uT },
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uT; varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float k = floor(vUv.x * 8.0);
  vec2 p = vec2(fract(vUv.x * 8.0) - 0.5, (vUv.y - 0.5) * 0.75 / (4.2 / 8.0)) * 2.0;
  float r = length(p);
  float disc = smoothstep(0.82, 0.78, r);
  float ring = smoothstep(0.05, 0.0, abs(r - 0.8));
  // Lit part of the phase k (0 new … 4 full … 7 waning): the terminator an ellipse.
  float ph = k / 8.0 * 6.2831853;
  float x = p.x / max(1e-3, sqrt(max(0.0, 1.0 - p.y * p.y)));
  float lit = ph < 3.14159 ? step(cos(ph), x) : step(x, -cos(ph));
  float glow = (ring * 0.6 + disc * lit * 0.55) * (0.75 + 0.25 * sin(uT * 0.8 + k));
  float crack = vnoise2(vUv * vec2(80.0, 14.0));
  glow *= 0.75 + 0.35 * crack;
  if (glow < 0.01) discard;
  gl_FragColor = vec4(vec3(${AG.r}, ${AG.g}, ${AG.b}) * glow * 0.8, 1.0);
}`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    ),
  )
  mural.position
    .copy(end.p)
    .addScaledVector(end.up, 2.35 * muralScale + muralLift)
    .addScaledVector(end.along, endDepth)
  mural.scale.setScalar(muralScale)
  mural.quaternion.copy(basis(end)) // (facing back down the passage)
  root.add(mural)

  // ── The probe: a small Earth spacecraft, taken and left here ──
  const pr = new THREE.Group()
  pr.position.copy(probe.p)
  pr.quaternion.copy(basis(probe)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0.7, -0.12)))
  root.add(pr)
  const foil = keepM(new THREE.MeshStandardMaterial({ color: 0x8a6a2c, roughness: 0.55, metalness: 0.85 }))
  foil.onBeforeCompile = (sh) => {
    // Crumpled foil: a bump from noise.
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFP = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFP;\n' + NOISE_GLSL)
      .replace(
        '#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\nnormal = normalize(normal + (vec3(vnoise3(vFP * 40.0), vnoise3(vFP * 40.0 + 7.0), vnoise3(vFP * 40.0 + 13.0)) - 0.5) * 0.22);',
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.6 + 0.2 * vnoise3(vFP * 6.0);') // (dulled with dust)
  }
  foil.customProgramCacheKey = () => 'probe-foil'
  const metal = keepM(new THREE.MeshStandardMaterial({ color: 0x9da2a8, roughness: 0.4, metalness: 0.9 }))
  const cells = keepM(new THREE.MeshStandardMaterial({ color: 0x14204a, roughness: 0.25, metalness: 0.6 }))
  const box = new THREE.Mesh(keep(new THREE.BoxGeometry(0.7, 0.5, 0.6, 6, 4, 6)), foil)
  box.position.y = 0.25
  box.castShadow = true
  pr.add(box)
  const dish = new THREE.Mesh(
    keep(
      new THREE.LatheGeometry(
        Array.from({ length: 10 }, (_, i) => new THREE.Vector2(0.02 + i * 0.04, i * i * 0.0035)),
        32,
      ),
    ),
    metal,
  )
  dish.position.set(0.1, 0.55, 0.05)
  dish.rotation.set(0.9, 0, 0.5) // (bent over)
  dish.material.side = THREE.DoubleSide
  pr.add(dish)
  const mast = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6)), metal)
  mast.position.set(-0.25, 0.65, -0.2)
  mast.rotation.z = 0.6
  pr.add(mast)
  const panel = new THREE.Mesh(keep(new THREE.BoxGeometry(1.1, 0.025, 0.45)), cells)
  panel.position.set(0.95, 0.06, 0.35)
  panel.rotation.set(0.12, 0.5, 0.18) // (snapped off, lying beside it)
  panel.castShadow = true
  pr.add(panel)

  return {
    root,
    update(t: number) {
      uT.value = t
      globe.rotation.y = t * 0.12
      rings[0].rotation.z = -0.15 + t * 0.05
      rings[1].rotation.z = 0.3 - t * 0.07
      const a = t * 0.35
      moon.position.set(Math.cos(a) * 0.94, 2.05 + Math.sin(a) * 0.2, Math.sin(a) * 0.94)
    },
    dispose() {
      for (const g of geos) g.dispose()
      for (const m of mats) m.dispose()
    },
  }
}
