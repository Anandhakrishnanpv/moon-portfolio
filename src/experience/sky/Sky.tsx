import { useMemo, useRef } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import { EARTH_ANGULAR_DIAMETER, EARTH_DIR, EPOCH_JD, SKY, SKY_DISTANCE, SUN_ANGULAR_DIAMETER, SUN_DIR, skyDir } from '../world/constants'
import { NOISE_GLSL } from '../../shaders/common'
import { gmst, type Vec3 } from './ephemeris'
import { BRIGHT_STARS, GALACTIC_CENTRE, GALACTIC_POLE, radec, starColour } from './stars'
import { GPU } from '../../app/gpu'
import { flag } from '../../stores/profileFlags'
import { revealUniforms } from '../reveal/reveal'
import { LOOK } from '../world/look'
import { FIGURES, P_FIGURE } from './constellations'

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
  useFrame(({ camera }) => group.current?.position.copy(camera.position))
  return (
    <group ref={group}>
      {/* (not on integrated graphics: a full-screen pass, and barely visible at daylight exposure) */}
      <SkyDome />
      {!flag('nomilky') && GPU.dedicated && <MilkyWay />}
      {!flag('nostars') && <StarsAndPlanets />}
      {!flag('nostars') && <Constellations />}
      {!flag('nosun') && <Sun />}
      {!flag('noearth') && <Earth />}
    </group>
  )
}

/** When this session started: sky time runs on from the epoch at the real rate from here. */
const START = Date.now()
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
      hi = Math.pow(10, 0.45 * 6.5)
    while (items.length < (GPU.dedicated ? 6000 : 3000)) {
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
      const k = Math.min(I, 1.6)
      col.set([it.col[0] * k, it.col[1] * k, it.col[2] * k], i * 3)
      size[i] = 1.5 * Math.min(3.2, Math.max(1, Math.pow(I, 0.25)))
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
uniform float uRevealSky; varying vec3 vC;
void main() {
#include <logdepthbuf_fragment>
  float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
  gl_FragColor = vec4(vC * exp(-d * d * 14.0) * uRevealSky, 1.0);
}`,
        uniforms: { uRevealSky: revealUniforms.uRevealSky },
        vertexColors: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={-3} />
}

/** The Milky Way: a faint band along the galactic plane, brightest toward the galactic centre. */
function MilkyWay() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        defines: GPU.dedicated ? {} : { LITE: '' }, // (integrated graphics: one noise lookup, no dust lanes)
        uniforms: { uPole: { value: local(GALACTIC_POLE) }, uCentre: { value: local(GALACTIC_CENTRE) }, uRevealSky: revealUniforms.uRevealSky },
        side: THREE.BackSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vD;
void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
        fragmentShader: `#include <logdepthbuf_pars_fragment>
uniform vec3 uPole, uCentre; uniform float uRevealSky; varying vec3 vD;
${NOISE_GLSL}
void main() {
#include <logdepthbuf_fragment>
  vec3 d = normalize(vD);
  float b = asin(clamp(dot(d, uPole), -1.0, 1.0)); // galactic latitude
  float band = exp(-pow(b / 0.16, 2.0));
  float core = 1.0 + 2.0 * exp(-pow(acos(clamp(dot(d, uCentre), -1.0, 1.0)) / 0.6, 2.0));
#ifdef LITE
  float clumps = 0.45 + 0.55 * vnoise3(d * 9.0), lanes = 1.0;
#else
  float clumps = 0.45 + 0.55 * (vnoise3(d * 9.0) * 0.6 + vnoise3(d * 23.0) * 0.4);
  float lanes = 1.0 - 0.6 * smoothstep(0.55, 0.8, vnoise3(d * 14.0 + 3.0)) * exp(-pow(b / 0.05, 2.0)); // dust lanes
#endif
  vec3 glow = vec3(0.9, 0.88, 0.95) * 0.012 * band * core * clumps * lanes;
  // So faint it would show 8-bit steps: dither by a fraction of one step.
  glow += (hash12(gl_FragCoord.xy) - 0.5) * 0.0015 * step(0.0005, glow.g);
  gl_FragColor = vec4(max(glow, 0.0) * uRevealSky, 1.0);
}`,
      }),
    [],
  )
  return (
    <mesh material={mat} renderOrder={-4} frustumCulled={false}>
      <sphereGeometry args={[SKY_DISTANCE * 1.45, 48, 24]} />
    </mesh>
  )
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
    if (g.current) g.current.scale.setScalar(k > 0.001 ? 0.3 + 0.7 * k : 1e-6)
  })
  return (
    <group ref={g} position={p}>
      <mesh renderOrder={-2}>
        <sphereGeometry args={[r, 24, 12]} />
        <meshBasicMaterial color={new THREE.Color(1, 0.98, 0.94).multiplyScalar(40)} toneMapped={false} fog={false} />
      </mesh>
      {/* A soft glare from the camera's optics (there's no air to make a halo). */}
      <sprite scale={[r * 14, r * 14, 1]} renderOrder={-2}>
        <spriteMaterial
          map={glareTexture()}
          color={new THREE.Color(1, 0.97, 0.9).multiplyScalar(2.2)}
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

/**
 * The sky behind everything (the game's look, not the airless black): a glow along the horizon the colour
 * of the distance haze, so the far ground melts into it; deep blue-black overhead, where the stars are; a
 * warm halo around the low Sun. Cheap: a few operations per pixel.
 */
function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uSun: { value: SUN_DIR.clone() }, uHaze: { value: LOOK.haze.clone() }, uReveal: revealUniforms.uRevealSky },
        vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uSun; uniform vec3 uHaze; uniform float uReveal; varying vec3 vD;
void main() {
  vec3 d = normalize(vD);
  float e = d.y;
  vec3 zenith = vec3(0.0015, 0.002, 0.006);
  vec3 c = mix(uHaze, zenith, smoothstep(-0.02, 0.35, e));
  float s = max(dot(d, uSun), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.5, e);
  c += vec3(0.045, 0.03, 0.016) * pow(s, 12.0) * low + vec3(0.16, 0.12, 0.07) * pow(s, 90.0);
  gl_FragColor = vec4(c * mix(0.15, 1.0, uReveal), 1.0);
}`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    [],
  )
  return (
    <mesh material={mat} renderOrder={-5} frustumCulled={false}>
      <sphereGeometry args={[SKY_DISTANCE * 1.4, 32, 16]} />
    </mesh>
  )
}

/**
 * Constellation figures (sky/constellations.ts): faint blue lines between the true stars, each figure's
 * stars drawn as points; and the P, our own figure beside Earth, in warm gold. Lines stop short of each
 * star so the star itself stays clean.
 */
function Constellations() {
  const { lines, points, mats } = useMemo(() => {
    const seg: number[] = [],
      segCol: number[] = [],
      pts: number[] = [],
      ptCol: number[] = [],
      ptSize: number[] = []
    const R = SKY_DISTANCE * 0.98
    const blue = [0.3, 0.5, 0.85],
      gold = [1.0, 0.72, 0.32]
    const add = (dirs: THREE.Vector3[], pairs: [number, number][], mags: number[], col: number[], lineK: number) => {
      for (const [a, b] of pairs) {
        // Trim each end by a little so the line doesn't run into the star.
        const A = dirs[a],
          B = dirs[b]
        const ang = A.angleTo(B)
        const trim = Math.min(0.25, 0.006 / Math.max(ang, 1e-4))
        const p = A.clone().lerp(B, trim).normalize().multiplyScalar(R)
        const q = A.clone().lerp(B, 1 - trim).normalize().multiplyScalar(R)
        seg.push(p.x, p.y, p.z, q.x, q.y, q.z)
        for (let k = 0; k < 2; k++) segCol.push(col[0] * lineK, col[1] * lineK, col[2] * lineK)
      }
      dirs.forEach((d, i) => {
        const p = d.clone().multiplyScalar(R)
        pts.push(p.x, p.y, p.z)
        const b = Math.min(2.2, 1.8 * Math.pow(10, -0.4 * (mags[i] - 1)))
        ptCol.push(col === gold ? b : 0.9 * b, col === gold ? b * 0.85 : 0.95 * b, col === gold ? b * 0.6 : b)
        ptSize.push(col === gold ? 5 : 2.5 + 2.5 * Math.min(1, b))
      })
    }
    for (const f of FIGURES) {
      const dirs = f.stars.map(([, ra, dec]) => local(radec(ra, dec)).normalize())
      add(dirs, f.lines, f.stars.map((st) => st[3]), blue, 0.2)
    }
    // The P, beside Earth.
    const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
    const deg = Math.PI / 180
    const pDirs = P_FIGURE.points.map(([el, daz]) => skyDir(el * deg, earthAz + (P_FIGURE.azimuthFromEarth + daz / Math.cos(el * deg)) * deg))
    add(pDirs, P_FIGURE.lines, pDirs.map(() => 0.6), gold, 0.75)

    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    lg.setAttribute('color', new THREE.Float32BufferAttribute(segCol, 3))
    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    pg.setAttribute('color', new THREE.Float32BufferAttribute(ptCol, 3))
    pg.setAttribute('size', new THREE.Float32BufferAttribute(ptSize, 1))
    // (Drawn in the opaque pass, first, like the stars: the massifs and ground then simply paint over them.
    // As transparent objects they'd draw last and show through the far ridges.)
    const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: false, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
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
    return { lines: lg, points: pg, mats: { lineMat, pointMat } }
  }, [])
  useFrame(({ gl }) => {
    // Come up with the sky in the opening; points sized for the screen's pixel ratio.
    const k = revealUniforms.uRevealSky.value
    mats.lineMat.color.setScalar(k)
    mats.pointMat.uniforms.uFade.value = k
    mats.pointMat.uniforms.uPx.value = gl.getPixelRatio()
  })
  return (
    <>
      <lineSegments geometry={lines} material={mats.lineMat} renderOrder={-3} frustumCulled={false} />
      <points geometry={points} material={mats.pointMat} renderOrder={-3} frustumCulled={false} />
    </>
  )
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
  const day = useLoader(THREE.TextureLoader, '/textures/sky/earth-day-2k.jpg')
  day.colorSpace = THREE.SRGBColorSpace
  day.anisotropy = 8
  const r = SKY_DISTANCE * Math.tan(EARTH_ANGULAR_DIAMETER / 2)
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
    const g = (gmst(EPOCH_JD + (Date.now() - START) / 86400000) * Math.PI) / 180
    b.x.set(...SKY.toLocal([Math.cos(g), Math.sin(g), 0])) // Greenwich, on the equator
    b.e.set(...SKY.toLocal([Math.sin(g), -Math.cos(g), 0])) // 90° W, i.e. −(90° E): three's +z
    b.m.makeBasis(b.x, b.pole, b.e)
    m.quaternion.setFromRotationMatrix(b.m)
  })
  return (
    <mesh ref={mesh} position={EARTH_DIR.clone().multiplyScalar(SKY_DISTANCE)} material={mat} renderOrder={-2}>
      <sphereGeometry args={[r, 64, 32]} />
    </mesh>
  )
}
