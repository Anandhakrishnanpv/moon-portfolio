import { moodUniforms } from '../../systems/audio/moodState'
import { useReveal } from '../../stores/reveal'
import { dayNight } from '../world/daynight'
import { useMemo, useRef } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { createDeepSky, DEEP_SKY_SCALE } from './deepSky'
import * as THREE from 'three'
import { EARTH_ANGULAR_DIAMETER, EARTH_DIR, EPOCH_JD, SKY, SKY_DISTANCE, SUN_ANGULAR_DIAMETER, SUN_DIR, skyDir } from '../world/constants'
import { NOISE_GLSL } from '../../shaders/common'
import { gmst, type Vec3 } from './ephemeris'
import { BRIGHT_STARS, GALACTIC_CENTRE, GALACTIC_POLE, radec, starColour } from './stars'
import { ANISO, GPU } from '../../app/gpu'
import { flag } from '../../stores/profileFlags'
import { revealUniforms } from '../reveal/reveal'
import { LOOK } from '../world/look'
import { skyFrame } from '../world/skyFrame'
import { SUN_NOW } from '../world/sunClock'
import { FIGURES, P_FIGURE } from './constellations'
import { MORE_FIGURES } from './constellationsMore'
import { Mothership } from './Mothership'
import { WanderingP } from './wanderingP'
import { asset } from '../../utils/asset'

/**
 * The lunar sky at the epoch (world/constants.ts), every body where it really was (sky/ephemeris.ts):
 *  - black: no air to scatter light;
 *  - the Sun, a 0.54° disc, with a little glare from the camera's optics;
 *  - Earth at its true size (1.81°), showing the face that was turned to the Moon then, lit by the same
 *    Sun (so its phase is right), turning in real time;
 *  - the naked-eye planets at their true positions and magnitudes;
 *  - the brightest stars from the catalogue, fainter ones generated to match the Milky Way's spread, and
 *    the faint band of the Milky Way itself along the true galactic plane.
 * Brightness between stars and planets is true to their magnitudes. The exposure is not: a camera
 * exposed for the sunlit ground shows no stars at all (as in the Apollo photographs); this sky is
 * exposed so the brighter stars and planets show.
 * Everything rides with the camera at a fixed distance, so it never gets closer.
 */
export function Sky() {
  const group = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    // Rides with the camera, turned to the rover's place on the moon (always daytime: world/skyFrame.ts).
    group.current?.position.copy(camera.position)
    group.current?.quaternion.copy(skyFrame.q)
  })
  return (
    <group ref={group}>
      {/* The black sky, its horizon haze, and the deep sky (Milky Way, nebulae: baked once, deepSky.ts). */}
      <SkyDome />
      {!flag('nostars') && <StarsAndPlanets />}
      {!flag('nostars') && <Constellations />}
      {!flag('nostars') && <WanderingPStars />}
      {!flag('nosun') && <Sun />}
      {!flag('noearth') && <Earth />}
      {/* The mothership, in its cloud (Mothership.tsx). */}
      {/* (not seen from orbit before the start: the sky is drawn round the camera, and out there it would hang in front of the moon) */}
      {!flag('nomother') && (
        <OnlyStarted>
          <Mothership />
        </OnlyStarted>
      )}
    </group>
  )
}

/** When this session started: sky time runs on from the epoch at the real rate from here. */
const START = Date.now()
const EARTH_SCALE = 3.5
const EXPOSURE = 6 // brightness of a magnitude −1.46 point (Sirius); others scale as 10^(−0.4 Δm)
const local = (v: Vec3) => new THREE.Vector3(...SKY.toLocal(v))

const PLANET_COLOUR: Record<string, [number, number, number]> = {
  mercury: [0.9, 0.82, 0.74],
  venus: [1, 0.96, 0.86],
  mars: [1, 0.55, 0.36],
  jupiter: [1, 0.9, 0.78],
  saturn: [1, 0.86, 0.62],
  uranus: [0.7, 0.88, 1],
  neptune: [0.55, 0.7, 1],
}

/** Stars and planets as points: brightness from magnitude, colour from temperature (or the planet's). */
/** Its children, shrunk to nothing until the visitor starts (still compiled with the rest, being in the scene). */
function OnlyStarted({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    if (g.current) g.current.scale.setScalar(useReveal.getState().started ? 1 : 1e-6)
  })
  return <group ref={g}>{children}</group>
}
function StarsAndPlanets() {
  const geo = useMemo(() => {
    const items: { dir: THREE.Vector3; mag: number; col: [number, number, number] }[] = []
    for (const [, ra, dec, mag, bv] of BRIGHT_STARS) items.push({ dir: local(radec(ra, dec)), mag, col: starColour(bv) })
    // Fainter stars, generated (deterministically): magnitudes from the star-count law N(<m) ∝ 10^(0.45 m),
    // denser toward the galactic plane, colours mostly white-yellow with some blue and orange.
    let seed = 12345
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    const pole = new THREE.Vector3(...GALACTIC_POLE)
    const lo = Math.pow(10, 0.45 * 2.2),
      hi = Math.pow(10, 0.45 * 7.2)
    // (to magnitude 7.2: about what a dark site shows a dark-adapted eye; on the airless Moon, more)
    while (items.length < (GPU.dedicated ? 16000 : 7000)) {
      const u = rnd() * 2 - 1,
        a = rnd() * Math.PI * 2,
        s = Math.sqrt(1 - u * u)
      const eq = new THREE.Vector3(s * Math.cos(a), s * Math.sin(a), u)
      const b = Math.asin(eq.dot(pole))
      if (rnd() > 0.3 + 0.7 * Math.exp(-((b / 0.3) ** 2))) continue
      const mag = Math.log10(lo + rnd() * (hi - lo)) / 0.45
      const bv = Math.min(1.9, Math.max(-0.3, 0.6 + (rnd() + rnd() + rnd() - 1.5) * 0.7))
      items.push({ dir: local(eq.toArray() as Vec3), mag, col: starColour(bv) })
    }
    // The P's surroundings: a loose cluster of faint stars round the figure, so it sits in a rich patch of
    // sky rather than on empty black (a little open cluster of our own).
    {
      const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
      const deg = Math.PI / 180
      const c = skyDir(26 * deg, earthAz + (P_FIGURE.azimuthFromEarth + 4) * deg)
      const e1 = new THREE.Vector3().crossVectors(c, new THREE.Vector3(0, 1, 0)).normalize()
      const e2 = new THREE.Vector3().crossVectors(e1, c)
      for (let i = 0; i < (GPU.dedicated ? 700 : 300); i++) {
        const r = Math.pow(rnd(), 0.7) * 0.26,
          a = rnd() * Math.PI * 2
        const dir = c
          .clone()
          .addScaledVector(e1, Math.cos(a) * r)
          .addScaledVector(e2, Math.sin(a) * r)
          .normalize()
        const mag = 4.6 + rnd() * 2.6
        items.push({ dir, mag, col: starColour(-0.1 + rnd() * 0.9) })
      }
    }
    for (const p of SKY.planets) items.push({ dir: new THREE.Vector3(...p.dir), mag: p.magnitude, col: PLANET_COLOUR[p.name] })
    const n = items.length
    const pos = new Float32Array(n * 3),
      col = new Float32Array(n * 3),
      size = new Float32Array(n)
    items.forEach((it, i) => {
      const I = EXPOSURE * Math.pow(10, -0.4 * (it.mag + 1.46))
      pos.set(
        it.dir
          .clone()
          .multiplyScalar(SKY_DISTANCE * 1.4)
          .toArray(),
        i * 3,
      )
      // Bright points saturate and spread a little (as on a sensor); faint ones dim.
      // (a floor for the faint ones: a camera exposed for the sunlit ground would lose them, but the sky
      // reads as a sky only with them — a fine dust of stars at every magnitude down to 7)
      const k = Math.min(Math.max(I, 0.16 + (0.22 * Math.max(0, 7.2 - it.mag)) / 4), 1.6)
      col.set([it.col[0] * k, it.col[1] * k, it.col[2] * k], i * 3)
      size[i] = (it.mag > 5.5 ? 1.7 : 2.0) * Math.min(3.2, Math.max(1, Math.pow(I, 0.25)))
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    return g
  }, [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aSize; varying vec3 vC;
void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize; gl_Position = projectionMatrix * mv;
#include <logdepthbuf_vertex>
}`,
        fragmentShader: `#include <logdepthbuf_pars_fragment>
uniform float uRevealSky; uniform float uStarGain; varying vec3 vC;
void main() {
#include <logdepthbuf_fragment>
  float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
  gl_FragColor = vec4(vC * exp(-d * d * 14.0) * uRevealSky * uStarGain, 1.0);
}`,
        uniforms: { uRevealSky: revealUniforms.uRevealSky, uStarGain: moodUniforms.uStarGain }, // (the stars brighten with the music's quiet moods: audio/mood.ts)
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={902} />
}

function Sun() {
  const r = SKY_DISTANCE * Math.tan(SUN_ANGULAR_DIAMETER / 2)
  const p = SUN_DIR.clone().multiplyScalar(SKY_DISTANCE)
  const g = useRef<THREE.Group>(null)
  useFrame(() => {
    // Comes up with the rest of the sky in the opening.
    const k = revealUniforms.uRevealSky.value
    // (Scaled to nothing rather than hidden: hidden objects aren't precompiled, and compiling the Sun's
    // shaders the first time it came into view froze the game for a moment.)
    // Where the clock has it (world/sunClock.ts); the ground hides it as it sets, and once it's well below the
    // horizon it's scaled away the same way.
    if (!g.current) return
    g.current.position.copy(SUN_NOW).multiplyScalar(SKY_DISTANCE)
    g.current.scale.setScalar(k > 0.001 && dayNight.elevation > -0.03 ? 0.3 + 0.7 * k : 1e-6)
  })
  return (
    <group ref={g} position={p}>
      <mesh renderOrder={903}>
        <sphereGeometry args={[r, 24, 12]} />
        {/* The disc, with limb darkening: hottest and whitest at the centre, the edge ~40% dimmer and warmer. */}
        <shaderMaterial
          toneMapped={false}
          fog={false}
          vertexShader={`varying vec3 vN; varying vec3 vV; void main() { vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`}
          fragmentShader={`varying vec3 vN; varying vec3 vV; void main() {
  float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  float limb = 1.0 - 0.6 * (1.0 - mu) - 0.2 * (1.0 - mu * mu);
  vec3 col = mix(vec3(1.0, 0.86, 0.66), vec3(1.0, 0.985, 0.955), smoothstep(0.0, 0.8, mu));
  gl_FragColor = vec4(col * 44.0 * limb, 1.0);
}`}
        />
      </mesh>
      {/* A soft glare from the camera's optics (there's no air to make a halo). */}
      <sprite scale={[r * 14, r * 14, 1]} renderOrder={903}>
        <spriteMaterial
          map={glareTexture()}
          color={new THREE.Color(1, 0.96, 0.88).multiplyScalar(1.5)} // (the wide bloom is the lens's: RenderPipeline flare())
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>
    </group>
  )
}

// (All the sky draws after the ground, which the depth test then spares: only the sky pixels that show
// are shaded. Drawn first, the dome alone shaded the whole screen, ~3 ms a frame on integrated graphics.)

/**
 * The sky behind everything (the game's look, not the airless black): a glow along the horizon the colour
 * of the distance haze, so the far ground melts into it; deep blue-black overhead, where the stars are; a
 * warm halo around the low Sun. Cheap: a few operations per pixel.
 */
const deepCache = new WeakMap<THREE.WebGLRenderer, ReturnType<typeof createDeepSky>>()

function SkyDome() {
  const gl = useThree((s) => s.gl)
  // (Baked once per renderer and kept: it lives as long as the page. Not disposed on unmount — React's
  // development double-mount would dispose it straight after the bake.)
  const deep = useMemo(() => {
    if (flag('nomilky')) return null
    const cached = deepCache.get(gl)
    if (cached) return cached
    // The nebulae's places: up the sky, round from Earth (elevation, azimuth from Earth's, degrees).
    const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
    const at = (el: number, daz: number) => skyDir((el * Math.PI) / 180, earthAz + (daz * Math.PI) / 180)
    const sky = createDeepSky(
      gl,
      {
        pole: local(GALACTIC_POLE),
        centre: local(GALACTIC_CENTRE),
        nebulae: [at(34, 75), at(52, -70), at(74, 170)],
        galaxy: at(26, -135),
        more: [at(18, 120), at(44, 20), at(30, -100), at(62, -150), at(40, 155)],
        // Violet clouds at different depths (far ones first: broad, faint, bluer; near ones fine, bright, dusty).
        violets: [
          { dir: at(48, -125), r: 0.34, detail: 4.5, bright: 0.55, near: 0.1 },
          { dir: at(24, 100), r: 0.3, detail: 5, bright: 0.6, near: 0.25 },
          { dir: at(70, -20), r: 0.3, detail: 6.5, bright: 0.75, near: 0.5 },
          { dir: at(58, 118), r: 0.24, detail: 8, bright: 0.85, near: 0.7 },
          { dir: at(52, 25), r: 0.28, detail: 9, bright: 1.0, near: 1.0 },
        ],
      },
      GPU.dedicated ? 1024 : 512,
    )
    deepCache.set(gl, sky)
    return sky
  }, [gl])
  // One face of the deep sky a frame until it's all baked (deepSky.ts).
  useFrame(() => {
    if (deep && !deep.done) deep.done = deep.step()
    mat.uniforms.uSun.value.copy(SUN_NOW) // (the glow round the Sun follows it: world/sunClock.ts)
  })
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        defines: deep ? { DEEP: '' } : {},
        uniforms: {
          uSun: { value: SUN_DIR.clone() },
          uHaze: { value: LOOK.haze.clone() },
          uReveal: revealUniforms.uRevealSky,
          uDeep: { value: deep?.rt.texture ?? null },
          uDeepScale: { value: DEEP_SKY_SCALE },
        },
        vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uSun; uniform vec3 uHaze; uniform float uReveal; varying vec3 vD;
uniform samplerCube uDeep; uniform float uDeepScale;
${NOISE_GLSL}
void main() {
  vec3 d = normalize(vD);
  float e = d.y;
  vec3 zenith = vec3(0.0007, 0.0008, 0.0011); // (black: no blue cast — there's no air to scatter light)
  vec3 c = mix(uHaze, zenith, smoothstep(-0.02, 0.35, e));
  float s = max(dot(d, uSun), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.5, e);
  c += vec3(0.02, 0.017, 0.014) * pow(s, 12.0) * low + vec3(0.12, 0.105, 0.088) * pow(s, 90.0);
#ifdef DEEP
  // The deep sky (one read of the baked cube), washed out towards the horizon haze and near the Sun's glare.
  vec3 ds = textureCube(uDeep, d).rgb;
  float clear = smoothstep(-0.02, 0.3, e) * (1.0 - 0.85 * pow(s, 6.0));
  c += ds * ds * uDeepScale * clear * uReveal;
  c += (hash12(gl_FragCoord.xy) - 0.5) * 0.0025 * step(0.0005, c.g); // (dither: no 8-bit steps)
#endif
  gl_FragColor = vec4(c * mix(0.15, 1.0, uReveal), 1.0);
}`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [deep],
  )
  return (
    <mesh material={mat} renderOrder={900} frustumCulled={false}>
      <sphereGeometry args={[SKY_DISTANCE * 1.4, 32, 16]} />
    </mesh>
  )
}

/**
 * Constellations: all 88 figures' stars (sky/constellations.ts, constellationsMore.ts), a touch brighter than
 * the field, and their stick figures as faint lines stopped short of the stars. (The P is WanderingPStars.)
 */
function Constellations() {
  const { points, pointMat, lines, lineMat } = useMemo(() => {
    const pts: number[] = [],
      ptCol: number[] = [],
      ptSize: number[] = []
    const R = SKY_DISTANCE * 0.98
    const add = (dirs: THREE.Vector3[], mags: number[]) => {
      dirs.forEach((d, i) => {
        const p = d.clone().multiplyScalar(R)
        pts.push(p.x, p.y, p.z)
        const b = Math.min(2.2, 1.8 * Math.pow(10, -0.4 * (mags[i] - 1)))
        ptCol.push(0.9 * b, 0.95 * b, b)
        ptSize.push(2.5 + 2.5 * Math.min(1, b))
      })
    }
    const linePts: number[] = []
    for (const f of [...FIGURES, ...MORE_FIGURES]) {
      const dirs = f.stars.map(([, ra, dec]) => local(radec(ra, dec)).normalize())
      // The figure: faint lines, stopped short of each star so the stars stand clear of them.
      for (const [a, b] of f.lines) {
        const A = dirs[a]
          .clone()
          .lerp(dirs[b], 0.12)
          .normalize()
          .multiplyScalar(R * 1.001)
        const B = dirs[b]
          .clone()
          .lerp(dirs[a], 0.12)
          .normalize()
          .multiplyScalar(R * 1.001)
        linePts.push(A.x, A.y, A.z, B.x, B.y, B.z)
      }
      add(
        dirs,
        f.stars.map((st) => st[3]),
      )
    }
    // (The P, beside Earth, is its own: it wanders — WanderingPStars.)

    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    pg.setAttribute('color', new THREE.Float32BufferAttribute(ptCol, 3))
    pg.setAttribute('size', new THREE.Float32BufferAttribute(ptSize, 1))
    // (Drawn in the opaque pass, first, like the stars: the ground then simply paints over them.)
    const pointMat = new THREE.ShaderMaterial({
      uniforms: { uFade: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float uPx;
void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uPx; }`,
      fragmentShader: `varying vec3 vC; uniform float uFade;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC * exp(-r * 4.0) * uFade, 1.0); }`,
      transparent: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3))
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(0.32, 0.45, 0.75),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
    return { points: pg, pointMat, lines: lg, lineMat }
  }, [])
  useFrame(({ gl }) => {
    // Come up with the sky in the opening; points sized for the screen's pixel ratio.
    const k = revealUniforms.uRevealSky.value
    pointMat.uniforms.uFade.value = k
    lineMat.opacity = 0.26 * k
    pointMat.uniforms.uPx.value = gl.getPixelRatio()
  })
  return (
    <>
      <lineSegments geometry={lines} material={lineMat} renderOrder={901} frustumCulled={false} />
      <points geometry={points} material={pointMat} renderOrder={902} frustumCulled={false} />
    </>
  )
}

/**
 * The P, our own figure beside Earth, in warm gold: it holds for ten seconds, then its stars drift off one by
 * one across the sky and come home about two minutes later, new paths every time (sky/wanderingP.ts). Ten
 * points, moved on the CPU from the clock alone (smooth at any frame rate), one draw.
 */
function WanderingPStars() {
  const { geo, mat, wander, pos } = useMemo(() => {
    const deg = Math.PI / 180
    const home = P_FIGURE.points.map(([el, daz]) => [el, P_FIGURE.azimuthFromEarth + daz / Math.cos(el * deg)] as [number, number])
    const wander = new WanderingP(home)
    const n = home.length
    const pos = new Float32Array(n * 3)
    const b = Math.min(2.2, 1.8 * Math.pow(10, -0.4 * (0.6 - 1)))
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([b, b * 0.85, b * 0.6], i * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const mat = new THREE.ShaderMaterial({
      uniforms: { uFade: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute vec3 color; varying vec3 vC; uniform float uPx;
void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = 6.0 * uPx; }`,
      fragmentShader: `varying vec3 vC; uniform float uFade;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; gl_FragColor = vec4(vC * exp(-r * 4.0) * uFade, 1.0); }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    return { geo, mat, wander, pos }
  }, [])
  const s = useMemo(() => ({ t0: -1, p: [0, 0] as [number, number], v: new THREE.Vector3(), earthAz: Math.atan2(EARTH_DIR.x, -EARTH_DIR.z) }), [])
  useFrame(({ clock, gl }) => {
    mat.uniforms.uFade.value = revealUniforms.uRevealSky.value
    mat.uniforms.uPx.value = gl.getPixelRatio()
    // (its clock starts when the visitor does: the opening always shows the P whole)
    if (s.t0 < 0 && useReveal.getState().started) s.t0 = clock.elapsedTime
    const t = s.t0 < 0 ? 0 : clock.elapsedTime - s.t0
    const R = SKY_DISTANCE * 0.98,
      deg = Math.PI / 180
    for (let i = 0; i < wander.home.length; i++) {
      const [el, az] = wander.at(i, t, s.p)
      const d = skyDir(el * deg, s.earthAz + az * deg, s.v)
      pos[i * 3] = d.x * R
      pos[i * 3 + 1] = d.y * R
      pos[i * 3 + 2] = d.z * R
    }
    geo.attributes.position.needsUpdate = true
  })
  return <points geometry={geo} material={mat} renderOrder={902} frustumCulled={false} />
}

let glare: THREE.Texture | null = null
function glareTexture(): THREE.Texture {
  if (glare) return glare
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,0.9)')
  grd.addColorStop(0.08, 'rgba(255,250,240,0.35)')
  grd.addColorStop(0.3, 'rgba(255,245,230,0.06)')
  grd.addColorStop(1, 'rgba(255,240,220,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  glare = new THREE.CanvasTexture(c)
  return glare
}

function Earth() {
  const day = useLoader(THREE.TextureLoader, asset('textures/sky/earth-day-2k.jpg'))
  day.colorSpace = THREE.SRGBColorSpace
  day.anisotropy = ANISO
  // Drawn 3.5× its true size: Earth looms close over the little moon.
  const r = SKY_DISTANCE * Math.tan((EARTH_ANGULAR_DIAMETER * EARTH_SCALE) / 2)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uDay: { value: day }, uSun: { value: SUN_DIR.clone() }, uRevealSky: revealUniforms.uRevealSky },
        vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vN; varying vec3 vObj; varying vec3 vV;
void main() {
  vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vObj = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`,
        fragmentShader: `#include <logdepthbuf_pars_fragment>
uniform sampler2D uDay; uniform vec3 uSun; uniform float uRevealSky; varying vec2 vUv; varying vec3 vN; varying vec3 vObj; varying vec3 vV;
${NOISE_GLSL}
void main() {
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN);
  float d = dot(N, uSun);
  vec3 c = texture2D(uDay, vUv).rgb;
  // Seen from space Earth is bright (Bond albedo ~0.3, three times the Moon's) and two-thirds cloud:
  // procedural cloud bands (the day map has none) fixed to the globe so they turn with it, oceans lifted
  // by Rayleigh blue, glint, a soft terminator.
  float ocean = step(c.r + 0.02, c.b);
  c = mix(c, vec3(0.16, 0.30, 0.62), ocean * 0.45);
  float cn = vnoise3(vObj * 5.0) * 0.5 + vnoise3(vObj * 13.0) * 0.3 + vnoise3(vObj * 31.0) * 0.2;
  float cl = smoothstep(0.42, 0.68, cn);
  c = mix(c, vec3(0.95), cl * 0.9);
  vec3 H = normalize(uSun + vV);
  float spec = pow(max(dot(N, H), 0.0), 60.0) * ocean * (1.0 - cl) * 0.6;
  float lit = smoothstep(-0.08, 0.2, d);
  vec3 col = c * lit * 2.8 + spec * lit;
  // Atmosphere: a thin blue limb on the sunlit side.
  float rim = pow(1.0 - max(dot(N, vV), 0.0), 3.0);
  col += vec3(0.25, 0.5, 1.0) * rim * smoothstep(-0.25, 0.35, d) * 1.2;
  gl_FragColor = vec4(col * uRevealSky, 1.0);
}`,
      }),
    [day],
  )
  // Earth's orientation: its axis and the Greenwich meridian, turning with sidereal time from the epoch at
  // the real rate (one turn in 23.93 h). On three's sphere the day map puts Greenwich at +x, 90° E at −z
  // and the north pole at +y.
  const mesh = useRef<THREE.Mesh>(null)
  const b = useMemo(() => ({ m: new THREE.Matrix4(), pole: new THREE.Vector3(...SKY.earthPole), x: new THREE.Vector3(), e: new THREE.Vector3() }), [])
  useFrame(() => {
    const m = mesh.current
    if (!m) return
    mat.uniforms.uSun.value.copy(skyFrame.sun) // (its shading is in world space, and the sky turns)
    const g = (gmst(EPOCH_JD + (Date.now() - START) / 86400000) * Math.PI) / 180
    b.x.set(...SKY.toLocal([Math.cos(g), Math.sin(g), 0])) // Greenwich, on the equator
    b.e.set(...SKY.toLocal([Math.sin(g), -Math.cos(g), 0])) // 90° W, i.e. −(90° E): three's +z
    b.m.makeBasis(b.x, b.pole, b.e)
    m.quaternion.setFromRotationMatrix(b.m)
  })
  return (
    <mesh ref={mesh} position={EARTH_DIR.clone().multiplyScalar(SKY_DISTANCE)} material={mat} renderOrder={903}>
      <sphereGeometry args={[r, 64, 32]} />
    </mesh>
  )
}
