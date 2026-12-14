import { useEffect, useMemo, useRef } from 'react'
import { timed } from '../../utils/perfMarks'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { holoLight } from '../stations/holoAnchor'
import { EARTH_DIR, SKY, SUN_DIR } from './constants'
import { LOOK } from './look'
import { skyFrame, updateSkyFrame } from './skyFrame'
import { revealUniforms } from '../reveal/reveal'
import { shadowPass } from './shadowProxy'
import { cinema } from './cinema'
import { dayNight } from './daynight'
import { SUN_NOW } from './sunClock'
import { pipeline } from '../../app/pipelineState'
import { useTour } from '../../systems/tour/tour'
import { tourFocus } from '../camera/tourCamera'

const SUN_INTENSITY = 3.4
/** Something that casts a shadow moved near the camera this frame (the NPC rover): redraw the shadow map. */
export const shadowWake = { frames: 0 }
const EARTHSHINE = 0.3 * (6371 / SKY.earthDistanceKm) ** 2 * SKY.earthLit
import { PRESETS, useSettings } from '../../stores/settings'

const UP = new THREE.Vector3(0, 1, 0)
const SUN_AZ0 = Math.atan2(SUN_DIR.x, -SUN_DIR.z)
const SUN_STEP = Math.cos(0.12 * (Math.PI / 180))
const envTurn = new THREE.Quaternion(),
  envQ = new THREE.Quaternion()
const NEST_AIR = new THREE.Color(0.009, 0.0078, 0.0068)

/**
 * Light on the Moon: one hard light source, the Sun, and nothing from the black sky. What fills the
 * shadows is light reflected from the sunlit regolith around you (and a whisper of earthshine), which is
 * also what metals reflect: the environment map is black above the horizon and lit grey ground below.
 *
 * The shadow map follows the focus point (the rover), covering a ~70 m square at up to 2048² (by quality
 * preset): the rover, rocks and their shadows are sharp. The terrain's own long shadows are baked (chunk.ts).
 */
export function Lighting({ focus }: { focus: React.RefObject<THREE.Vector3 | null> }) {
  const sun = useRef<THREE.DirectionalLight>(null)
  const { gl, scene } = useThree()
  const mapSize = PRESETS[useSettings((s) => s.quality)].shadowMap
  // The square the Sun's shadow map covers (half its side, m): 100 m on the high preset's 4096² map (2.4 cm a texel),
  // 70 m otherwise (owner, 2026-12-14: "a good draw distance" — the rocks' and props' shadows further out).
  const half = mapSize >= 4096 ? 50 : 35

  // Lunar environment for reflections and diffuse fill: black sky, sunlit ground.
  const env = useMemo(() => {
    const s = new THREE.Scene()
    const geo = new THREE.SphereGeometry(10, 64, 32)
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { uSun: { value: SUN_DIR.clone() }, uEarth: { value: EARTH_DIR.clone() } },
      vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform vec3 uEarth;
void main() {
  vec3 d = normalize(vD);
  // Ground below the horizon: sunlit regolith (albedo ~0.1, sun 13° up), brighter toward the Sun's side
  // (the back-scattering regolith) — and the black sky above.
  float below = smoothstep(0.02, -0.04, d.y);
  float side = 0.6 + 0.4 * max(dot(normalize(vec3(uSun.x, 0.0, uSun.z)), normalize(vec3(d.x, 0.0, d.z))), 0.0);
  vec3 ground = vec3(0.12, 0.12, 0.122) * side;
  // The sky the metal reflects: the horizon glow fading to deep blue overhead, white toward the Sun.
  float up = max(d.y, 0.0);
  vec3 sky = mix(vec3(0.09, 0.11, 0.17), vec3(0.012, 0.016, 0.03), smoothstep(0.0, 0.6, up));
  sky += vec3(0.5, 0.46, 0.4) * pow(max(dot(d, uSun), 0.0), 12.0) * 0.3;
  // Earth: a small bright spot high in the sky.
  float earth = smoothstep(0.9995, 0.9999, dot(d, uEarth)) * 2.0;
  gl_FragColor = vec4(mix(sky, ground, below) + vec3(0.35, 0.5, 0.8) * earth, 1.0);
}`,
    })
    s.add(new THREE.Mesh(geo, mat))
    const pm = new THREE.PMREMGenerator(gl)
    const rt = pm.fromScene(s, 0.02)
    pm.dispose()
    geo.dispose()
    mat.dispose()
    return rt.texture
  }, [gl])

  const hemi = useRef<THREE.HemisphereLight>(null)
  const earthLight = useRef<THREE.DirectionalLight>(null)
  useEffect(() => {
    scene.environment = env
    scene.background = new THREE.Color(0x000000)
    scene.fog = new THREE.FogExp2(LOOK.haze.getHex(), LOOK.hazeDensity)
    ;(scene.fog as THREE.FogExp2).color.copy(LOOK.haze)
    return () => {
      scene.environment = null
      scene.fog = null
    }
  }, [scene, env])

  const target = useMemo(() => new THREE.Object3D(), [])
  // The shadow map is redrawn only when something in it may have changed: when the rover has moved (more
  // than its suspension's millimetre jitter at rest), and for a short while after a shadow caster is
  // added (the rover, rocks). Redrawing it every frame cost ~20 FPS at rest (docs/PERFORMANCE.md).
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    // (merged shadows are in the scene only while the shadow map is drawn: inner/shadowProxy.ts)
    const l = sun.current
    const base = l?.shadow.updateMatrices
    if (l && base)
      l.shadow.updateMatrices = function (light) {
        shadowPass(true)
        base.call(this, light)
      }
    const before = scene.onBeforeRender
    scene.onBeforeRender = (...a) => {
      before.apply(scene, a)
      shadowPass(false)
    }
    return () => {
      gl.shadowMap.autoUpdate = true
      scene.onBeforeRender = before
      if (l && base) l.shadow.updateMatrices = base
    }
  }, [gl, scene])
  const fresh = useRef({ frames: 90, children: -1, count: 0, drawn: new THREE.Vector3(Infinity, 0, 0), sunDrawn: new THREE.Vector3() })
  const [innerSun, sunDir, lx, ly] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], [])
  useFrame(() => {
    // (the tour's subject while "View the Work" has the camera: every station in sunlight)
    const f = useTour.getState().mode === 'work' && tourFocus.lengthSq() > 0 ? tourFocus : focus.current
    const l = sun.current
    if (!f || !l) return
    // The sky over the rover (always daytime: world/skyFrame.ts), and everything lit from it.
    updateSkyFrame(f)
    // (the reflections' environment was made for the morning Sun: turned round the up axis to the Sun's bearing
    // now, so the sunlit side of the ground the metals reflect keeps facing the Sun)
    envTurn.setFromAxisAngle(UP, SUN_AZ0 - Math.atan2(SUN_NOW.x, -SUN_NOW.z))
    envQ.copy(skyFrame.q).multiply(envTurn)
    scene.environmentRotation.setFromQuaternion(envQ)
    hemi.current?.position.copy(skyFrame.frame.up)
    earthLight.current?.position.copy(skyFrame.earth).multiplyScalar(100)
    // In the cave the open sky's fill is gone: the reflections' and the fill lights' share falls to a
    // trace, and the rover's headlamp (world/Cave.tsx) is the light.
    const dark = 1 - 0.94 * cinema.cave
    // (in the research hall, its own lab lighting: a soft even fill from the ceiling panels — the hemisphere
    // light raised, no new light, which every material in the scene would pay for)
    // (and in the hollow: the city's own glow, a cool fill from below and the dark above)
    // (and in the hollow: lit as the surface is — an artificial sun high in the crust's underside, the
    // hollow's own daylight (docs/HOLLOW-MOON.md), its fill and its shadows the surface's)
    const io = cinema.innerOpen * cinema.innerLight
    // (the nest's air: thick, the far end of a tunnel lost in it)
    const fog = scene.fog as THREE.FogExp2 | null
    if (fog) {
      fog.density = THREE.MathUtils.lerp(LOOK.hazeDensity, 0.021, cinema.innerOpen)
      fog.color.copy(LOOK.haze).lerp(NEST_AIR, cinema.innerOpen)
    }
    scene.environmentIntensity = dark + 0.8 * cinema.lab + 0.12 * io
    if (hemi.current) hemi.current.intensity = LOOK.fill * (dark + 6 * cinema.lab + 0.72 * io + 1.2 * Math.max(0, cinema.inner - io))
    // night (world/daynight.ts): the Sun gone; earthshine, cool, carries the ground; the fill falls away
    const night = dayNight.k
    if (earthLight.current) {
      earthLight.current.intensity = SUN_INTENSITY * (EARTHSHINE * dark * (1 - night) + 0.13 * night)
      earthLight.current.color.setRGB(1 - 0.32 * night, 1 - 0.18 * night, 1)
    }
    scene.environmentIntensity *= 1 - 0.8 * night
    if (hemi.current) hemi.current.intensity *= 1 - 0.72 * night
    // (all of it, deep in: the buried passage casts no sunlight shadow — world/Cave.tsx — so the ground
    // overhead is what keeps the Sun out)
    l.intensity = (SUN_INTENSITY * (1 - cinema.cave) + SUN_INTENSITY * 0.1 * io) * dayNight.sun
    l.shadow.camera.up.copy(skyFrame.frame.up) // (never parallel to the low Sun)
    // Shadows come up at the end of the opening (reveal/reveal.ts).
    l.shadow.intensity = revealUniforms.uRevealShadow.value
    const s = fresh.current
    if (f.distanceToSquared(s.drawn) > 0.004 * 0.004) s.frames = Math.max(s.frames, 1)
    // (and as the Sun moves: redrawn every ~0.12° of its path, about twice a second — shadow tips step by a few
    // centimetres, where redrawing every frame would cost what the redraw-on-change saves: docs/PERFORMANCE.md)
    if (skyFrame.sun.dot(s.sunDrawn) < SUN_STEP) s.frames = Math.max(s.frames, 1)
    if (cinema.innerOpen > 0.001 && cinema.innerOpen < 0.999) s.frames = Math.max(s.frames, 1)
    if (shadowWake.frames > 0) {
      s.frames = Math.max(s.frames, shadowWake.frames)
      shadowWake.frames = 0
    }
    // (counted every 12th frame: there are thousands of objects)
    let n = s.children
    if (++s.count % 12 === 0 || s.children < 0) {
      n = 0
      scene.traverse((o) => void (o.castShadow && n++))
    }
    if (n !== s.children) {
      s.children = n
      s.frames = Math.max(s.frames, 30)
    }
    if (s.frames <= 0) return
    // (on a fast screen the shadow is drawn every other frame — a sixth of the frame — but only while the rover
    // is nearly still: driving, a skipped frame left the rover's own shadows a step behind it on every other
    // frame, and its panels flickered light and dark at half the frame rate — owner's recording, 2026-12-10)
    const moving = f.distanceToSquared(s.drawn) > 0.03 * 0.03
    if (pipeline.hz > 75 && !moving && s.count % 2 === 1 && s.frames < 20) return
    // (at night there's no sunlight to cast it)
    if (dayNight.sun < 0.001) return
    // (nor in the caves: the Sun is out, and the surface is undrawn)
    if (cinema.cave > 0.99) return
    s.frames--
    s.drawn.copy(f)
    s.sunDrawn.copy(skyFrame.sun)
    // Centre the shadow camera on the focus, snapped to whole shadow texels (no shimmering), and redraw.
    const texel = (2 * half) / mapSize
    // (the hollow's sun: 55° up over wherever you are, from the east; blended in as you leave the rock)
    innerSun.copy(skyFrame.frame.up).multiplyScalar(0.82).addScaledVector(skyFrame.frame.east, 0.5).addScaledVector(skyFrame.frame.south, 0.28).normalize()
    sunDir.copy(skyFrame.sun).lerp(innerSun, cinema.innerOpen).normalize()
    // Snapped across the light's own axes (the shadow map's rows and columns): on this moon the Sun's
    // direction turns as you drive, so snapping along world x and z — as before — left the map sliding by
    // fractions of a texel each redraw, and shadow edges crawled.
    lx.crossVectors(skyFrame.frame.up, sunDir).normalize()
    ly.crossVectors(sunDir, lx)
    const a = f.dot(lx),
      b = f.dot(ly)
    target.position
      .copy(f)
      .addScaledVector(lx, Math.round(a / texel) * texel - a)
      .addScaledVector(ly, Math.round(b / texel) * texel - b)
    target.updateMatrixWorld()
    l.position.copy(target.position).addScaledVector(sunDir, 400)
    gl.shadowMap.needsUpdate = true
    timed('shadowRedraw', () => 0)
  })

  return (
    <>
      <primitive object={target} />
      {/* The station hologram's light: dark until a panel opens (stations/holoAnchor.ts). */}
      <primitive object={holoLight} />
      <directionalLight
        ref={sun}
        target={target}
        color={LOOK.key}
        intensity={SUN_INTENSITY}
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={300}
        shadow-camera-far={520}
        shadow-bias={-0.00025}
        shadow-normalBias={0.06}
      />
      {/* Earthshine, from where Earth stands: sunlight reflected by Earth (albedo ~0.3) from a disc 1.8°
          across, times the share of it that is lit. About 1/18,000 of the sunlight: it changes nothing on
          sunlit ground, only in the deepest shadows. */}
      <directionalLight
        ref={earthLight}
        color={new THREE.Color(0.55, 0.68, 1)}
        intensity={SUN_INTENSITY * EARTHSHINE}
        position={EARTH_DIR.clone().multiplyScalar(100)}
      />
      {/* The fill: cool from the sky, warm bounce from below. */}
      <hemisphereLight ref={hemi} args={[LOOK.fillSky, LOOK.fillGround, LOOK.fill]} />
    </>
  )
}
