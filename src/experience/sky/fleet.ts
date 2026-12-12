import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * The mothership's fleet: about a hundred small craft coming and going, launched from its bays out to deep
 * space and back. Some pass nearer us than the mothership (bigger, quick across the sky), most go far out
 * behind and above it and dwindle to specks of engine light; every run its own path, speed and distance.
 *
 * Cheap: two draws for the lot (the hulls, one instanced geometry; the engine glows, one set of points), and
 * no work on the CPU each frame — every craft's place is worked out in the vertex shader from the clock and
 * its own random numbers (the same code in both draws, so glow and hull stay together). Each run is a cubic
 * Bézier from a bay (leaving along the bay's mouth) to a far point; the far point, the curve and the craft's
 * way (out or in) are new every run, hashed from the craft and the run's number.
 *
 * The design is our own: a slim six-sided dart with a split tail of two swept fins and twin engine pods.
 * In the mothership's frame and units (ship metres), so it rides with it (Mothership.tsx).
 */
export const FLEET_SIZE = 100

/** A bay the craft leave from and return to: where its mouth is, the way out of it, and its share of traffic. */
export interface Bay {
  at: THREE.Vector3
  out: THREE.Vector3
  share: number
}

function buildHull() {
  const parts: THREE.BufferGeometry[] = []
  const put = (g: THREE.BufferGeometry, glow: number, m: THREE.Matrix4) => {
    const geo = (g.index ? g.toNonIndexed() : g).applyMatrix4(m)
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
    geo.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(glow), 1))
    parts.push(geo)
  }
  const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))
  // (unit length ≈ 1 along +x, nose forward; scaled per craft)
  put(new THREE.CylinderGeometry(0.07, 0.09, 0.6, 6), 0, M(0, 0, 0, 0, 0, -Math.PI / 2)) // fuselage
  put(new THREE.ConeGeometry(0.07, 0.32, 6), 0, M(0.46, 0, 0, 0, 0, -Math.PI / 2)) // nose
  put(new THREE.BoxGeometry(0.12, 0.03, 0.05), 0, M(0.22, 0.07, 0, 0, 0, 0)) // canopy ridge
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.34, 0.014, 0.2), 0, M(-0.2, 0, s * 0.15, 0, s * 0.55, 0)) // swept fin
    put(new THREE.CylinderGeometry(0.035, 0.04, 0.22, 6), 0, M(-0.3, 0, s * 0.26, 0, 0, -Math.PI / 2)) // engine pod
    put(new THREE.CircleGeometry(0.032, 8), 1, M(-0.412, 0, s * 0.26, 0, -Math.PI / 2, 0)) // its glowing throat
  }
  put(new THREE.CircleGeometry(0.06, 8), 1, M(-0.302, 0, 0, 0, -Math.PI / 2, 0)) // the main engine
  return mergeGeometries(parts)!
}

/** The pose code shared by both draws: where craft i is, which way it heads, and how much of it shows. */
const POSE_GLSL = /* glsl */ `
attribute float aSeed; attribute vec3 aBay; attribute vec3 aOut; attribute vec4 aRun;
uniform float uT; uniform vec3 uToCam; uniform vec3 uUp;
vec3 h3(float n) { return fract(sin(vec3(n, n + 1.37, n + 2.71) * vec3(43758.5453, 22578.1459, 19642.3490))); }
vec3 bez(vec3 a, vec3 b, vec3 c, vec3 d, float t) { float s = 1.0 - t; return s * s * s * a + 3.0 * s * s * t * b + 3.0 * s * t * t * c + t * t * t * d; }
vec3 bezD(vec3 a, vec3 b, vec3 c, vec3 d, float t) { float s = 1.0 - t; return 3.0 * s * s * (b - a) + 6.0 * s * t * (c - b) + 3.0 * t * t * (d - c); }
// out: place (ship metres), heading (unit), how much shows (0…1), and nearness of the run's far end to us (0…1).
void craftPose(out vec3 pos, out vec3 fwd, out float vis, out float flare) {
  float period = aRun.x;
  float cyc = (uT + aRun.y) / period;
  float k = floor(cyc), u = fract(cyc) / 0.88; // (the rest of each cycle: gone, out in the deep or in the bay)
  vec3 r = h3(aSeed * 17.13 + k * 3.71), q = h3(aSeed * 5.31 + k * 9.17 + 4.0);
  float inbound = step(0.5, r.z);
  // The far end: all round the mothership, mostly above it and behind; about one run in three swings out toward us.
  vec3 side = normalize(cross(uUp, uToCam));
  float az = r.x * 6.2832;
  float el = mix(-0.25, 1.15, r.y);
  vec3 dir = normalize(side * cos(el) * cos(az) + uToCam * cos(el) * sin(az) * (q.z < 0.3 ? 1.0 : -0.6) + uUp * sin(el));
  float dist = mix(5000.0, 22000.0, q.x * q.x);
  float tc = dot(dir, uToCam);
  if (tc > 0.0) dist = min(dist, 6600.0 / tc); // (never nearer us than ~2.9 km)
  vec3 far = aBay + dir * dist;
  vec3 lat = normalize(cross(dir, uUp + vec3(0.0, 0.0, 0.01))) * (q.y - 0.5) * dist * 0.7;
  vec3 b1 = aBay + aOut * (700.0 + 900.0 * q.y);
  vec3 b2 = mix(aBay, far, 0.55) + lat + uUp * dist * 0.15 * (r.y - 0.3);
  // Outbound: slow out of the bay, quicker and quicker out to the far end (where it's gone, at speed);
  // inbound, the same run backwards: in fast from the deep, slowing to dock.
  float v = clamp(u, 0.0, 1.0);
  float w = mix(v, 1.0 - v, inbound);
  float s = 1.0 - cos(w * 1.5708);
  pos = bez(aBay, b1, b2, far, s);
  fwd = normalize(bezD(aBay, b1, b2, far, max(s, 0.002)) + 1e-4) * mix(1.0, -1.0, inbound);
  vis = step(u, 1.0) * smoothstep(0.0, 0.02, w) * (1.0 - smoothstep(0.9, 0.99, w));
  flare = smoothstep(0.8, 0.95, w) * (1.0 - smoothstep(0.95, 0.99, w)); // (lighting up to leave, or arriving)
}
`

export function buildFleet(bays: Bay[], toCam: THREE.Vector3, up: THREE.Vector3, revealSky: { value: number }) {
  let seed = 2026
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
  const N = FLEET_SIZE
  const aSeed = new Float32Array(N),
    aBay = new Float32Array(N * 3),
    aOut = new Float32Array(N * 3),
    aRun = new Float32Array(N * 4)
  const total = bays.reduce((s, b) => s + b.share, 0)
  for (let i = 0; i < N; i++) {
    let pick = rnd() * total,
      b = bays[bays.length - 1]
    for (const c of bays) {
      pick -= c.share
      if (pick <= 0) {
        b = c
        break
      }
    }
    aSeed[i] = i + rnd()
    // (a little spread about the bay's mouth: not all out of one point)
    const j = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(120)
    aBay.set([b.at.x + j.x, b.at.y + j.y, b.at.z + j.z], i * 3)
    aOut.set(b.out.toArray(), i * 3)
    // Run length (s), phase, size (m: mostly small craft, a few big haulers), its engine's tint (0 blue … 1 warm).
    const big = rnd() < 0.12
    aRun.set([38 + rnd() * 70, rnd() * 400, big ? 120 + rnd() * 70 : 34 + rnd() * 40, rnd() < 0.2 ? 1 : 0], i * 4)
  }
  const uniforms = {
    uT: { value: 0 },
    uToCam: { value: toCam.clone().normalize() },
    uUp: { value: up.clone().normalize() },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uRevealSky: revealSky,
    uH: { value: 1000 },
  }

  // ── The hulls: one instanced geometry ──
  const hullBase = buildHull()
  const hullGeo = new THREE.InstancedBufferGeometry()
  for (const a of ['position', 'normal', 'aGlow']) hullGeo.setAttribute(a, hullBase.getAttribute(a))
  hullGeo.instanceCount = N
  hullGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1))
  hullGeo.setAttribute('aBay', new THREE.InstancedBufferAttribute(aBay, 3))
  hullGeo.setAttribute('aOut', new THREE.InstancedBufferAttribute(aOut, 3))
  hullGeo.setAttribute('aRun', new THREE.InstancedBufferAttribute(aRun, 4))
  const hullMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `${POSE_GLSL}
attribute float aGlow; varying float vGlow; varying vec3 vN; varying float vHaze; varying float vWarm;
void main() {
  vec3 p, f; float vis, flare; craftPose(p, f, vis, flare);
  vec3 z = normalize(cross(f, uUp + vec3(1e-3, 0.0, 0.0)));
  vec3 y = cross(z, f);
  float roll = sin(uT * 0.3 + aSeed) * 0.25;
  vec3 y2 = y * cos(roll) + z * sin(roll), z2 = z * cos(roll) - y * sin(roll);
  mat3 R = mat3(f, y2, z2);
  vec3 lp = p + R * (position * aRun.z * vis);
  vN = normalize(mat3(modelMatrix) * (R * normal));
  vGlow = aGlow * (1.0 + 2.0 * flare); vWarm = aRun.w;
  vec4 mv = modelViewMatrix * vec4(lp, 1.0);
  vHaze = smoothstep(1400.0, 4000.0, -mv.z); // (as the mothership's hull sinks into the gas with distance)
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uRevealSky; varying float vGlow; varying vec3 vN; varying float vHaze; varying float vWarm;
void main() {
  float l = max(dot(normalize(vN), uSun), 0.0);
  vec3 c = vec3(0.32, 0.34, 0.38) * (0.1 + 1.3 * l);
  c = mix(c, vec3(0.03, 0.045, 0.08), 0.25 + 0.5 * vHaze); // (seen through the nebula's gas, like the mothership)
  vec3 eng = mix(vec3(0.5, 1.2, 3.2), vec3(3.0, 1.7, 0.7), vWarm);
  c = mix(c, eng, step(0.5, vGlow) * min(vGlow, 1.5));
  gl_FragColor = vec4(c * uRevealSky, 1.0);
}`,
  })
  const hulls = new THREE.Mesh(hullGeo, hullMat)
  hulls.frustumCulled = false
  hulls.renderOrder = 904

  // ── The engine glows: one point a craft (what shows of the far ones: a speck of engine light) ──
  const glowGeo = new THREE.BufferGeometry()
  glowGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  glowGeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1))
  glowGeo.setAttribute('aBay', new THREE.BufferAttribute(aBay, 3))
  glowGeo.setAttribute('aOut', new THREE.BufferAttribute(aOut, 3))
  glowGeo.setAttribute('aRun', new THREE.BufferAttribute(aRun, 4))
  const glowMat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `${POSE_GLSL}
uniform float uH; varying vec3 vC; varying float vB;
void main() {
  vec3 p, f; float vis, flare; craftPose(p, f, vis, flare);
  vec4 mv = modelViewMatrix * vec4(p - f * aRun.z * 0.45, 1.0);
  float px = aRun.z * length(modelMatrix[0].xyz) / max(-mv.z, 1.0) * projectionMatrix[1][1] * 0.5 * uH;
  vB = vis * (0.6 + 0.4 * clamp(px / 6.0, 0.0, 1.0)) * (1.0 + 2.5 * flare);
  vC = mix(vec3(0.45, 0.75, 1.0), vec3(1.0, 0.72, 0.42), aRun.w);
  gl_Position = vis > 0.001 ? projectionMatrix * mv : vec4(0.0, 0.0, 2.0, 1.0);
  gl_PointSize = vis > 0.001 ? clamp(px * 0.5, 2.6, 16.0) * (1.0 + flare) : 0.0;
}`,
    fragmentShader: /* glsl */ `uniform float uRevealSky; varying vec3 vC; varying float vB;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard;
  gl_FragColor = vec4(vC * vB * 3.4 * (exp(-r * 6.0) + 0.6 * exp(-r * 40.0)) * uRevealSky, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
  const glows = new THREE.Points(glowGeo, glowMat)
  glows.frustumCulled = false
  glows.renderOrder = 906

  return {
    hulls,
    glows,
    /** Each frame: the clock, the Sun (world), the drawing buffer's height in pixels. */
    update(t: number, sun: THREE.Vector3, h: number) {
      uniforms.uT.value = t
      uniforms.uSun.value.copy(sun)
      uniforms.uH.value = h
    },
    dispose() {
      hullBase.dispose()
      hullGeo.dispose()
      hullMat.dispose()
      glowGeo.dispose()
      glowMat.dispose()
    },
  }
}
