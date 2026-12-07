import * as THREE from 'three'
import { asset } from '../utils/asset'
import { SHOTS, type MoonShot } from './journey'

/**
 * The desktop work page's picture (components/PortraitSite.tsx, wide): one Moon, NASA's (the 4k LROC colour and the
 * LOLA relief), lit as regolith; the Earth far behind it; the Milky Way all round. The camera orbits it — each
 * section of the page is a view (components/journey.ts: where from, how near, where the Sun is) — and the scroll
 * glides it round the globe from one to the next, never through it: the direction is slerped, the distance eased.
 * The last view drops low over the north pole, the Earth rising over the horizon.
 */

export interface MoonStage {
  /** s: where along the views (0 … SHOTS.length − 1, fractional between) */
  render(f: { s: number; arrive: number; leave: number; dt: number; px: number; py: number }): { altKm: number; lat: number; lon: number }
  project(lat: number, lon: number): { x: number; y: number; front: number }
  dispose(): void
}

const D2R = Math.PI / 180
/** a place on the Moon: three's sphere puts longitude 0 at +x, east toward −z, north up */
export const dirOf = (lat: number, lon: number) =>
  new THREE.Vector3(Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R))

const EARTH = new THREE.Vector3(60, -9.2, 15) // (the near side faces it: longitude 0)
const EARTH_R = 1.7

const MOON_VS = `varying vec3 vB; varying vec3 vW;
void main() { vB = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const MOON_FS = `uniform sampler2D uMap; uniform sampler2D uNrm; uniform vec3 uL; uniform float uES; uniform float uGain;
varying vec3 vB; varying vec3 vW;
void main() {
  vec3 B = normalize(vB);
  float u = atan(-B.z, B.x) / 6.2831853 + 0.5;
  float u2 = fract(u + 0.5) - 0.5;
  float uu = fwidth(u) <= fwidth(u2) + 1e-6 ? u : u2;
  vec2 uv = vec2(uu, asin(clamp(B.y, -1.0, 1.0)) / 3.1415927 + 0.5);
  vec3 a = pow(texture2D(uMap, uv).rgb, vec3(2.2));
  vec3 tn = texture2D(uNrm, uv).xyz * 2.0 - 1.0;
  vec3 east = normalize(cross(vec3(0.0, 1.0, 0.0), B) + vec3(0.0, 0.0, 1e-5));
  vec3 north = cross(B, east);
  vec3 n = normalize(east * tn.x + north * tn.y + B * tn.z * 0.8);
  vec3 L = normalize(uL);
  vec3 V = normalize(cameraPosition - vW);
  float mu0 = max(dot(n, L), 0.0), mu = max(dot(n, V), 0.0);
  float d = dot(B, L);
  // regolith: Lommel–Seeliger (the flat, bright full-moon disc) with a little Lambert, a hard terminator
  float ls = mix(mu0, 2.0 * mu0 / (mu0 + mu + 1e-3), 0.7) * smoothstep(-0.015, 0.06, d);
  vec3 c = a * ls * 1.9 * uGain;
  c += a * vec3(0.45, 0.58, 0.9) * uES * (1.0 - smoothstep(-0.05, 0.1, d)) * uGain; // earthshine
  c = c / (1.0 + c * 0.32);
  gl_FragColor = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`

export function createMoonStage(canvas: HTMLCanvasElement): MoonStage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  // (full sharpness up to a 2x screen: the Moon is the picture, its limb and craters should be crisp)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 4000)
  const loader = new THREE.TextureLoader()
  // (8x anisotropic filtering: the surface stays sharp where it curves away at the limb; 16x cost twice the texture
  // reads on two 4k maps for no visible gain)
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const tex = (url: string, srgb = true) => {
    const t = loader.load(asset(url))
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    return t
  }

  // the sky
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 48, 24),
    new THREE.MeshBasicMaterial({ map: tex('textures/planets/milky-way.jpg'), side: THREE.BackSide, color: new THREE.Color(0.34, 0.34, 0.38), depthWrite: false }),
  )
  sky.rotation.set(0.6, 0.4, 0.3)
  scene.add(sky)

  // the Moon: the 1k maps at once, then NASA's full 4k colour (4096x2048) and 4k relief, each sent to the GPU before
  // it's swapped in so the switch never stalls a frame
  const moonMat = new THREE.ShaderMaterial({
    vertexShader: MOON_VS,
    fragmentShader: MOON_FS,
    uniforms: {
      uMap: { value: tex('textures/moon/moon-color-1k.jpg', false) },
      uNrm: { value: tex('textures/moon/moon-normal-1k.jpg', false) },
      uL: { value: new THREE.Vector3(1, 0, 0) },
      uES: { value: 0.05 },
      uGain: { value: 1 },
    },
  })
  const hi = (url: string, key: 'uMap' | 'uNrm') =>
    loader.load(asset(url), (t) => {
      t.anisotropy = aniso
      t.wrapS = THREE.RepeatWrapping
      t.minFilter = THREE.LinearMipmapLinearFilter
      renderer.initTexture(t)
      moonMat.uniforms[key].value = t
    })
  hi('textures/moon/moon-color.jpg', 'uMap')
  hi('textures/moon/moon-normal.jpg', 'uNrm')
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 384, 192), moonMat)
  scene.add(moon)

  // the Earth, far off, lit by the same Sun, with its clouds and air
  const sunLight = new THREE.DirectionalLight(0xfff4e8, 2.6)
  scene.add(sunLight)
  scene.add(new THREE.AmbientLight(0x8090b0, 0.03))
  const earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), new THREE.MeshStandardMaterial({ map: tex('textures/planets/earth.jpg'), roughness: 1 }))
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 1.01, 96, 64),
    new THREE.MeshStandardMaterial({ alphaMap: tex('textures/planets/earth-clouds.jpg', false), color: 0xffffff, transparent: true, depthWrite: false, roughness: 1 }),
  )
  earth.add(clouds)
  earth.add(air(EARTH_R * 1.025))
  earth.position.copy(EARTH)
  earth.rotation.y = 2.2
  scene.add(earth)

  // each view's camera and Sun, for this screen's shape
  type Pose = { pos: THREE.Vector3; look: THREE.Vector3; L: THREE.Vector3; es: number }
  const fovT = Math.tan((camera.fov * D2R) / 2)
  const poseOf = (sh: MoonShot, k: number, asp: number): Pose => {
    if (k === SHOTS.length - 1) {
      // Earthrise: low over the north pole, looking along the horizon to the Earth
      // (low enough that the horizon dips only ~18°, looking 8° down: the ground across the foot of the frame, the
      // Earth above it)
      const pos = new THREE.Vector3(0.03, 1.12, 0.01)
      const look = new THREE.Vector3(EARTH.x, 1.12 - Math.tan(17.8 * D2R) * EARTH.x, 4)
      return { pos, look, L: new THREE.Vector3(0.2, 0.32, 0.92).normalize(), es: 0.06 }
    }
    const v = dirOf(sh.site.lat + (sh.offLat ?? 0), sh.site.lon + (sh.offLon ?? 0))
    const pos = v.clone().multiplyScalar(sh.dist)
    const fwd = v.clone().negate()
    let up = new THREE.Vector3(0, 1, 0)
    if (Math.abs(fwd.dot(up)) > 0.95) up = new THREE.Vector3(0, 0, -1)
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize()
    const camUp = new THREE.Vector3().crossVectors(right, fwd).normalize()
    // (the Moon set off to the right: the look point moved left of its centre)
    const look = right.clone().multiplyScalar(-sh.x * sh.dist * fovT * asp)
    // the Sun: round from behind the camera by the phase, about the camera's up, and lifted
    const L = v.clone().applyAxisAngle(camUp, sh.phase * D2R).addScaledVector(camUp, Math.sin(sh.sunUp * D2R)).normalize()
    return { pos, look, L, es: sh.phase > 80 ? 0.12 : 0.05 }
  }
  let poseAsp = 0
  let poses: Pose[] = []

  const slerpDir = (a: THREE.Vector3, b: THREE.Vector3, t: number) => {
    const d = THREE.MathUtils.clamp(a.dot(b), -1, 1)
    const th = Math.acos(d)
    if (th < 1e-4) return a.clone()
    const s = Math.sin(th)
    return a.clone().multiplyScalar(Math.sin((1 - t) * th) / s).addScaledVector(b, Math.sin(t * th) / s)
  }
  let time = 0
  const look = new THREE.Vector3()
  // Adaptive sharpness: start at the screen's full density (up to 2x); if frames run slow, step it down a quarter
  // at a time (never below 1x), and back up when there's headroom — a sharp Moon where the GPU can afford it, a
  // smooth one everywhere. (Changes at most every 1.5 s, so it never flickers.)
  const top = Math.min(devicePixelRatio, 2)
  let pr = top,
    ema = 1 / 60,
    since = 0

  function render(f: { s: number; arrive: number; leave: number; dt: number; px: number; py: number }) {
    ema += (Math.min(f.dt, 0.1) - ema) * 0.06
    since += f.dt
    if (since > 1.5) {
      const next = ema > 1 / 48 ? Math.max(1, pr - 0.25) : ema < 1 / 80 ? Math.min(top, pr + 0.25) : pr
      if (next !== pr) {
        pr = next
        renderer.setPixelRatio(pr)
        since = 0
      }
    }
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    const asp = w / h
    if (asp !== poseAsp) {
      poseAsp = asp
      poses = SHOTS.map((sh, k) => poseOf(sh, k, asp))
    }
    time += f.dt
    const s = THREE.MathUtils.clamp(f.s, 0, SHOTS.length - 1)
    const i = Math.min(Math.floor(s), SHOTS.length - 2)
    const t = s - i
    const A = poses[i],
      B = poses[i + 1]
    // round the globe: the direction slerped, the distance eased (so the camera never cuts through the Moon)
    const ra = A.pos.length(),
      rb = B.pos.length()
    const dir = slerpDir(A.pos.clone().normalize(), B.pos.clone().normalize(), t).normalize()
    // (a long swing round lifts out a little, so the globe stays whole in frame on the way)
    const swing = Math.acos(THREE.MathUtils.clamp(A.pos.clone().normalize().dot(B.pos.clone().normalize()), -1, 1))
    let r = ra + (rb - ra) * t + Math.sin(Math.PI * t) * swing * 0.35
    // a slow drift of its own, and the pointer's parallax: a degree or two round
    const drift = new THREE.Quaternion().setFromEuler(new THREE.Euler((f.py - 0.5) * 0.03 + Math.sin(time * 0.07) * 0.01, (f.px - 0.5) * -0.05 + Math.sin(time * 0.05) * 0.015, 0))
    dir.applyQuaternion(drift)
    // arriving: from further out; leaving: back out
    r *= 1 + (1 - f.arrive) * 0.9 + f.leave * 0.6
    camera.position.copy(dir).multiplyScalar(r)
    look.copy(A.look).lerp(B.look, t)
    let up = new THREE.Vector3(0, 1, 0)
    if (Math.abs(dir.dot(up)) > 0.97 && i < SHOTS.length - 2) up = new THREE.Vector3(0, 0, -1)
    camera.up.copy(up)
    camera.lookAt(look)
    const L = slerpDir(A.L, B.L, t).normalize()
    moonMat.uniforms.uL.value.copy(L)
    moonMat.uniforms.uES.value = A.es + (B.es - A.es) * t
    const gain = Math.min(1, f.arrive * 1.15) * (1 - f.leave)
    moonMat.uniforms.uGain.value = gain
    sunLight.position.copy(L).multiplyScalar(100)
    sunLight.intensity = 2.6 * gain
    ;(sky.material as THREE.MeshBasicMaterial).color.setScalar(0.34 * gain).b = 0.38 * gain
    clouds.rotation.y = time * 0.004
    earth.rotation.y = 2.2 + time * 0.01
    renderer.render(scene, camera)
    // where the camera is over: altitude, and the point below it
    const below = dir.clone().normalize()
    return { altKm: (r - 1) * 1737.4, lat: Math.asin(below.y) / D2R, lon: Math.atan2(-below.z, below.x) / D2R }
  }

  const v = new THREE.Vector3()
  function project(lat: number, lon: number) {
    const p = dirOf(lat, lon)
    const front = p.dot(camera.position.clone().sub(p).normalize())
    v.copy(p).project(camera)
    return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, front }
  }

  function dispose() {
    renderer.dispose()
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      ;(Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose())
    })
  }
  return { render, project, dispose }
}

/** the Earth's air: a thin shell lit only on the Sun's side, brightest at the limb */
function air(r: number) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(r, 64, 32),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      vertexShader: `varying vec3 vN; varying vec3 vW;
        void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vW;
        void main() { vec3 V = normalize(cameraPosition - vW); float rim = pow(clamp(1.0 + dot(vN, V), 0.0, 1.0), 4.0);
          gl_FragColor = vec4(vec3(0.35, 0.6, 1.0) * rim * 0.6, 1.0); }`,
    }),
  )
}
