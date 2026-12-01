import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { useInteraction } from '../../systems/interaction/interaction'
import { view } from '../../systems/interaction/view'
import { clearHologram, ensureHologram, holoAnchor, holoLight, holoSignal, useHoloSlots } from './holoAnchor'
import { asset } from '../../utils/asset'

/**
 * A station's hologram, projected into the world while its panel is open: a showcase in the manner of a
 * science-fiction briefing — a projector pad on the ground, a fan of light rising from its lens, a
 * holographic Earth turning behind the panel with satellites on their orbits, and the panel itself (the
 * station's section, with the menu beside it) hanging in the light. The panel is the page's own DOM
 * (components/StationUI.tsx, through portals into drei's Html), placed in the world with a CSS 3D
 * transform, so it is fixed in space: it keeps its place, size and perspective as the camera drifts.
 *
 * It behaves like projected light rather than a screen:
 *  - it is made of light: drawn additively (nothing behind it is hidden, the dark parts are see-through),
 *    and it lights the scene — a cyan light at its heart falls on the ground, the station and the rover,
 *    and a glow pools on the ground round the pad;
 *  - it comes from the emitter: the pad powers up from the lens outwards, the beam climbs out of the lens
 *    to the panel, then the panel opens out of the beam (StationUI.tsx: a line, then the panel), the globe
 *    is scanned into being; closing runs it back down into the lens;
 *  - the beam is a volume: brightest at the lens and fading as it spreads, with streaks and dust motes
 *    drifting up through it;
 *  - it is a signal: the emitter's output wanders a little and drops out briefly now and then — the
 *    beam, the light and the panel all flicker together (holoSignal, read by the panel as CSS variables).
 *
 * Frame (holoAnchor.ts): x right, y up, z towards the viewer; metres; the pad's centre on the ground.
 */

const CYAN = new THREE.Color(0.52, 0.72, 1.0) // (earthlight: the site's guidance colour, styles/global.css)
/** The panel's scale: 880 CSS px across 4.2 m (≈1 CSS px per screen pixel at 1080p in the framing). */
export const HOLO_PX = 4.2 / 880
const DF = HOLO_PX * 400 // drei's distanceFactor (one CSS px is distanceFactor/400 world units)
const CARD_Y = 2.25 // m: the panel's centre above the pad
const CARD_HALF_H = (400 / 2) * HOLO_PX
const BEAM_BOTTOM = 0.17
const BEAM_TOP = CARD_Y - CARD_HALF_H + 0.06
const SLOT_SHIFT = 133 * HOLO_PX // the slot is the panel plus the menu: shift it so the panel is over the pad
const GLOBE = { pos: [0.6, 4.75, -2.6] as const, r: 1.15 } // above and behind the panel (clear of its title)
const LIGHT_POWER = 3 // cd: the hologram's own light

const setMain = (el: HTMLElement | null) => useHoloSlots.getState().set('main', el)
const setCta = (el: HTMLElement | null) => useHoloSlots.getState().set('cta', el)

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const BASIC_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vP; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv; vP = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const PAD_FS = /* glsl */ `
uniform float uT, uOn, uFlk; uniform vec3 uColor;
varying vec3 vP;
float ring(float r, float r0, float w) { return 1.0 - smoothstep(0.0, w, abs(r - r0)); }
void main() {
  vec2 p = vP.xy; float r = length(p); float a = atan(p.y, p.x);
  float front = uOn * 1.9; // the power-up front, moving out from the lens
  float c = (1.0 - smoothstep(0.0, 0.13, r)) * 1.8; // the lens
  c += ring(r, 0.17, 0.025) * 1.3;
  c += ring(r, 0.42, 0.012) * 0.9;
  c += ring(r, 0.62, 0.022) * step(0.45, fract((a + uT * 0.4) * 24.0 / 6.2832)) * 0.85;
  c += ring(r, 0.88, 0.01) * 0.7;
  float sa = fract((a - uT * 0.25) * 6.0 / 6.2832);
  c += ring(r, 1.08, 0.04) * step(0.12, sa) * step(sa, 0.82) * 0.55;
  c += ring(r, 1.27, 0.03) * step(0.75, fract(a * 72.0 / 6.2832)) * 0.75;
  c += ring(r, 1.4, 0.012) * 1.1;
  c *= smoothstep(r - 0.04, r + 0.04, front) * (0.86 + 0.14 * sin(uT * 3.0 - r * 8.0));
  c += ring(r, front, 0.06) * (1.0 - uOn) * 2.2; // the front itself, while powering up
  gl_FragColor = vec4(uColor * c * uFlk, 1.0);
}`

const POOL_FS = /* glsl */ `
uniform float uOn, uFlk; uniform vec3 uColor; varying vec3 vP;
void main() {
  float r = length(vP.xy) / 3.4;
  float a = pow(max(0.0, 1.0 - r), 2.2) * 0.32 * uOn * uFlk;
  gl_FragColor = vec4(uColor * a, 1.0);
}`

const BEAM_FS = /* glsl */ `
uniform float uT, uGrow, uFlk, uGain; uniform vec3 uColor;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  float h = vUv.y;
  if (h > uGrow) discard;
  float fall = mix(1.0, 0.22, h); // brightest at the lens, spreading out
  float x = vUv.x * 6.2832;
  float streak = 0.55 + 0.45 * sin(x * 9.0 + sin(x * 31.0) * 0.8) * sin(x * 23.0 - uT * 0.6);
  float flow = 0.82 + 0.18 * sin(h * 38.0 - uT * 5.0);
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.4);
  float a = (0.1 + 0.55 * rim) * fall * streak * flow;
  a += (1.0 - smoothstep(0.0, 0.07, uGrow - h)) * step(uGrow, 0.995) * 1.1; // the leading edge, climbing
  gl_FragColor = vec4(uColor * a * uFlk * uGain, 1.0);
}`

const MOTE_VS = /* glsl */ `
uniform float uT, uPx, uH, uR0, uR1;
attribute vec4 aSeed; // height, angle, radius (0…1), speed
varying float vA;
void main() {
  float h = fract(aSeed.x + uT * aSeed.w);
  float r = aSeed.z * mix(uR0, uR1, h);
  float a = aSeed.y + uT * 0.15;
  vec3 p = vec3(cos(a) * r, ${BEAM_BOTTOM.toFixed(3)} + h * uH, sin(a) * r * 0.4);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 0.03 * uPx / -mv.z;
  vA = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.75, 1.0, h)) * (0.5 + 0.5 * sin(uT * 3.0 + aSeed.y * 9.0));
}`
const MOTE_FS = /* glsl */ `
uniform float uOn, uFlk; uniform vec3 uColor; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = (1.0 - smoothstep(0.1, 0.5, d)) * vA * uOn * uFlk;
  gl_FragColor = vec4(uColor * a * 1.6, 1.0);
}`

const GLOBE_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
void main() {
  vUv = uv; vY = position.y;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - w.xyz);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
const GLOBE_FS = /* glsl */ `
uniform sampler2D uMap; uniform float uT, uOn, uFlk, uR; uniform vec3 uColor;
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vY;
float gridLine(float v, float n) { float f = abs(fract(v * n + 0.5) - 0.5); return 1.0 - smoothstep(0.0, fwidth(v * n) * 1.2, f); }
void main() {
  float y = vY / uR * 0.5 + 0.5; // 0 at the bottom, 1 at the top
  float scan = uOn * 1.15;
  if (y > scan) discard;
  vec3 t = texture2D(uMap, vUv).rgb;
  float land = smoothstep(0.03, 0.14, (t.r + t.g) * 0.5 - t.b * 0.6);
  vec2 g = vUv * vec2(240.0, 120.0);
  float dots = 1.0 - smoothstep(0.2, 0.42, length(fract(g) - 0.5));
  float grid = max(gridLine(vUv.x, 18.0), gridLine(vUv.y, 9.0));
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
  float c = land * (0.3 + 0.7 * dots) * 0.75 + (1.0 - land) * 0.07 + grid * 0.1 + rim * 0.95;
  c *= 0.88 + 0.12 * sin(vY * 50.0 - uT * 4.0);
  c += (1.0 - smoothstep(0.0, 0.03, scan - y)) * step(uOn, 0.99) * 1.5; // the scan line, building it
  gl_FragColor = vec4(uColor * c * uFlk * 0.8, 1.0);
}`

function additive(fs: string, uniforms: Record<string, THREE.IUniform>, vs = BASIC_VS, side: THREE.Side = THREE.DoubleSide) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: vs,
    fragmentShader: fs,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side,
  })
}

/** Points round a unit ellipse (an orbit, drawn as a line). */
function orbitGeometry(n = 160) {
  const pts: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    pts.push(Math.cos(a), 0, Math.sin(a))
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
}

const ORBITS = [
  { r: 1.85, tilt: [0.22, 0, -0.18] as const, speed: 0.22, sats: [0, 2.6] },
  { r: 1.45, tilt: [-0.35, 0.5, 0.42] as const, speed: -0.31, sats: [1.2] },
]

export function StationHologram() {
  const open = useInteraction((s) => s.open)
  const openIdx = STATIONS.findIndex((s) => s.id === open)
  const [shown, setShown] = useState(-1)
  const time = useRef({ on: 0, off: -1, glitchAt: 4, glitchEnd: 0 })
  const lastGlitch = useRef(0)
  const root = useRef<THREE.Group>(null)
  const globe = useRef<THREE.Mesh>(null)
  const orbits = useRef<THREE.Group>(null)
  const sats = useRef<THREE.Mesh[]>([])
  const earth = useLoader(THREE.TextureLoader, asset('textures/sky/earth-day-2k.jpg'))
  const { size, camera } = useThree()

  const mats = useMemo(() => {
    const t = { value: 0 },
      flk = { value: 1 },
      color = { value: CYAN }
    return {
      t,
      flk,
      pad: additive(PAD_FS, { uT: t, uOn: { value: 0 }, uFlk: flk, uColor: color }),
      pool: additive(POOL_FS, { uOn: { value: 0 }, uFlk: flk, uColor: color }),
      beam: additive(BEAM_FS, { uT: t, uGrow: { value: 0 }, uFlk: flk, uGain: { value: 1 }, uColor: color }),
      core: additive(BEAM_FS, { uT: t, uGrow: { value: 0 }, uFlk: flk, uGain: { value: 1.6 }, uColor: color }),
      motes: additive(
        MOTE_FS,
        {
          uT: t,
          uOn: { value: 0 },
          uFlk: flk,
          uColor: color,
          uPx: { value: 800 },
          uH: { value: BEAM_TOP - BEAM_BOTTOM },
          uR0: { value: 0.18 },
          uR1: { value: 2.0 },
        },
        MOTE_VS,
      ),
      globe: additive(
        GLOBE_FS,
        { uT: t, uOn: { value: 0 }, uFlk: flk, uColor: color, uMap: { value: earth }, uR: { value: GLOBE.r } },
        GLOBE_VS,
        THREE.FrontSide,
      ),
      orbit: new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
      sat: new THREE.MeshBasicMaterial({
        color: CYAN.clone().multiplyScalar(2.5),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      base: new THREE.MeshStandardMaterial({ color: '#1b2230', metalness: 0.85, roughness: 0.34 }),
      trim: new THREE.MeshStandardMaterial({ color: '#3a4558', metalness: 0.9, roughness: 0.25 }),
    }
  }, [earth])

  const geo = useMemo(() => {
    const seeds = new Float32Array(170 * 4)
    for (let i = 0; i < 170; i++) seeds.set([Math.random(), Math.random() * Math.PI * 2, Math.sqrt(Math.random()), 0.05 + Math.random() * 0.09], i * 4)
    const motes = new THREE.BufferGeometry()
    motes.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(170 * 3), 3))
    motes.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 4))
    return {
      base: new THREE.CylinderGeometry(1.42, 1.55, 0.16, 64),
      lip: new THREE.TorusGeometry(1.48, 0.025, 8, 96),
      disc: new THREE.CircleGeometry(1.46, 96),
      pool: new THREE.CircleGeometry(3.4, 64),
      beam: new THREE.CylinderGeometry(2.05, 0.15, 1, 64, 1, true),
      core: new THREE.CylinderGeometry(0.85, 0.08, 1, 32, 1, true),
      motes,
      globe: new THREE.SphereGeometry(GLOBE.r, 64, 40),
      orbit: orbitGeometry(),
      sat: new THREE.SphereGeometry(0.035, 10, 8),
    }
  }, [])
  useEffect(
    () => () => {
      for (const m of Object.values(mats)) if (m instanceof THREE.Material) m.dispose()
      for (const g of Object.values(geo)) g.dispose()
    },
    [mats, geo],
  )

  // Opening: place it and power up; closing: power down, then let it go.
  useEffect(() => {
    const tm = time.current
    if (openIdx >= 0) {
      if (openIdx !== shown) ensureHologram(openIdx, view.pos)
      setShown(openIdx)
      tm.on = 0
      tm.off = -1
      tm.glitchAt = 3 + Math.random() * 3
    } else if (shown >= 0) tm.off = 0
    // (driven by the open station only)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openIdx])

  const basis = useMemo(() => new THREE.Matrix4(), [])
  useEffect(() => {
    const g = root.current
    if (!g || shown < 0) return
    g.position.copy(holoAnchor.pos)
    g.quaternion.setFromRotationMatrix(basis.makeBasis(holoAnchor.right, holoAnchor.up, holoAnchor.fwd))
  }, [shown, basis])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1)
    const tm = time.current
    const l = holoLight
    if (shown < 0) {
      holoSignal.power = 0
      if (l) l.intensity = 0
      return
    }
    mats.t.value += dt
    const T = mats.t.value
    let pad: number, grow: number, glob: number
    if (tm.off < 0) {
      tm.on += dt
      pad = smooth(0, 0.6, tm.on)
      grow = smooth(0.2, 0.75, tm.on)
      glob = smooth(0.55, 1.5, tm.on)
    } else {
      tm.off += dt
      const k = Math.min(1, tm.on / 0.75)
      pad = 1 - smooth(0.45, 0.85, tm.off)
      grow = k * (1 - smooth(0.25, 0.6, tm.off))
      glob = Math.min(1, tm.on / 1.5) * (1 - smooth(0.05, 0.4, tm.off))
      if (tm.off > 0.9) {
        setShown(-1)
        clearHologram()
        holoSignal.power = 0
        if (l) l.intensity = 0
        return
      }
    }
    // The emitter's output: a slow wander, and now and then a brief drop-out (not while it powers up).
    let flk = 0.93 + 0.04 * Math.sin(T * 1.7) + 0.03 * Math.sin(T * 5.3 + 1.1)
    if (tm.off < 0 && tm.on > 2 && T > tm.glitchAt) {
      tm.glitchEnd = T + 0.12 + Math.random() * 0.1
      tm.glitchAt = T + 3.5 + Math.random() * 5
    }
    const glitch = T < tm.glitchEnd ? 1 : 0
    if (glitch) flk *= 0.55 + 0.4 * Math.floor(Math.random() * 3) * 0.5
    mats.flk.value = flk
    holoSignal.power = pad
    holoSignal.flicker = flk
    holoSignal.glitch = glitch

    mats.pad.uniforms.uOn.value = pad
    mats.pool.uniforms.uOn.value = pad
    mats.beam.uniforms.uGrow.value = grow
    mats.core.uniforms.uGrow.value = grow
    mats.motes.uniforms.uOn.value = grow
    mats.motes.uniforms.uPx.value =
      (size.height * Math.min(2, window.devicePixelRatio || 1)) / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360))
    mats.globe.uniforms.uOn.value = glob
    mats.orbit.opacity = glob * 0.55 * flk
    mats.sat.opacity = glob * flk
    if (globe.current) globe.current.rotation.y += dt * 0.12
    ORBITS.forEach((o, i) => {
      o.sats.forEach((a0, j) => {
        const m = sats.current[i * 2 + j]
        if (!m) return
        const a = a0 + T * o.speed
        m.position.set(Math.cos(a) * o.r, 0, Math.sin(a) * o.r)
      })
    })
    if (orbits.current) orbits.current.rotation.y = T * 0.02
    if (l) {
      l.position.copy(holoAnchor.pos).addScaledVector(holoAnchor.up, 1.7).addScaledVector(holoAnchor.fwd, 0.5)
      l.intensity = LIGHT_POWER * Math.max(pad * 0.35, grow) * flk
    }
    // The panel on screen flickers with the emitter (StationUI.tsx reads these).
    // (Only the drop-outs reach the page: the slow wander of its brightness is a CSS animation, so the
    // panel's styles aren't recomputed every frame.)
    if (glitch !== lastGlitch.current) {
      lastGlitch.current = glitch
      for (const el of [useHoloSlots.getState().main, useHoloSlots.getState().cta]) {
        if (!el) continue
        el.style.setProperty('--flk', glitch ? flk.toFixed(3) : '1')
        el.classList.toggle('is-glitch', glitch > 0)
      }
    }
  })

  return (
    <>
      {shown >= 0 && (
        <group ref={root}>
          {/* The projector pad: a dark metal plinth, its top a lens and rings of light. */}
          <mesh geometry={geo.base} material={mats.base} position={[0, 0.05, 0]} castShadow receiveShadow />
          <mesh geometry={geo.lip} material={mats.trim} position={[0, 0.13, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={geo.disc} material={mats.pad} position={[0, 0.135, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={5} />
          <mesh geometry={geo.pool} material={mats.pool} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4} />
          {/* The beam: a flattened fan of light from the lens to the panel, a brighter core inside it. */}
          <group position={[0, (BEAM_BOTTOM + BEAM_TOP) / 2, 0]} scale={[1, BEAM_TOP - BEAM_BOTTOM, 0.4]}>
            <mesh geometry={geo.beam} material={mats.beam} renderOrder={6} />
            <mesh geometry={geo.core} material={mats.core} renderOrder={6} />
          </group>
          <points geometry={geo.motes} material={mats.motes} renderOrder={7} frustumCulled={false} />
          {/* The globe behind the panel, on a tilted axis, its satellites on their orbits. */}
          <group position={GLOBE.pos as unknown as [number, number, number]}>
            <mesh ref={globe} geometry={geo.globe} material={mats.globe} rotation={[0.35, 0, 0.18]} renderOrder={3} />
            <group ref={orbits}>
              {ORBITS.map((o, i) => (
                <group key={i} rotation={o.tilt as unknown as [number, number, number]}>
                  <lineLoop geometry={geo.orbit} material={mats.orbit} scale={o.r} renderOrder={3} />
                  {o.sats.map((_, j) => (
                    <mesh
                      key={j}
                      ref={(m) => {
                        if (m) sats.current[i * 2 + j] = m
                      }}
                      geometry={geo.sat}
                      material={mats.sat}
                      renderOrder={3}
                    />
                  ))}
                </group>
              ))}
            </group>
          </group>
          {/* The panel and its menu, and the button under them: the page's DOM, placed in the world. */}
          <Html transform distanceFactor={DF} position={[SLOT_SHIFT, CARD_Y, 0]} zIndexRange={[6, 0]} wrapperClass="holo3d" pointerEvents="auto">
            <div ref={setMain} className="holo3d__slot" />
          </Html>
          <Html transform distanceFactor={DF} position={[0, 0.5, 1.25]} rotation={[-0.4, 0, 0]} zIndexRange={[6, 0]} wrapperClass="holo3d" pointerEvents="auto">
            <div ref={setCta} className="holo3d__cta" />
          </Html>
        </group>
      )}
    </>
  )
}
