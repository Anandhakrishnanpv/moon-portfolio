import { GLYPHS, splitWord } from '../../content/wordGlyphs'
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { useInteraction } from '../../systems/interaction/interaction'
import { useWaypoint } from '../../systems/interaction/waypoint'
import { useTour } from '../../systems/tour/tour'
import { STATION_POS } from './stationPlace'
import { stationGlow } from './stationGlow'

/**
 * A station's signal: how it's found from across the plain, drawn as an instrument rather than a glowing
 * tube — in the site's art direction (styles/global.css):
 *  - the beam: a hairline core of light with a soft halo, 120 m tall, fading as it rises; never thinner
 *    than about a pixel and a half, however far;
 *  - transmission: rings of light rising up it from the station, widening and fading as they climb (a
 *    signal going out), with a bright point where each ring's edge turns away;
 *  - a scale of ticks up its foot, like a survey pole;
 *  - a label at the beam's head, set like the page: the station's number in mono and its name in the
 *    display serif's italic ("Undiscovered" until it has been found), facing the camera, a constant size
 *    on screen, fading out up close (the hologram guide takes over there) and far away.
 * Earthlight blue (guidance); the next station on the route in sunlight. Both step aside for "View the
 * Work" and fade as the rover arrives (stationGlow.beam).
 *
 * The beam is one camera-facing ribbon (turned about the station's up each frame); everything on it is
 * drawn by its shader in metres across and up the ribbon.
 */
const H = 120 // m: the beam's height
const AT = new THREE.Vector3(-0.45, 0, 0.35) // the beam's foot (the station's mast), station frame
const LABEL_Y = 9.5 // m: the label's height

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const FRAG = /* glsl */ `
uniform float uTime, uFade, uNext, uFound, uW, uPx;
varying vec2 vUv;
const float H = ${H.toFixed(1)};
void main() {
  float x = (vUv.x - 0.5) * uW;           // m across the ribbon
  float y = vUv.y * H;                     // m up
  float ax = abs(x);
  float px = uPx;                          // ~one screen pixel, in metres, at this distance
  float core = exp(-pow(ax / max(0.035, px * 0.9), 2.0));
  float halo = exp(-pow(ax / max(0.35, px * 9.0), 2.0)) * 0.18;
  // Rising up and fading: bright at the foot, gone by the top; a soft start at the ground.
  float up = y / H;
  float fade = (1.0 - smoothstep(0.0, 1.0, pow(up, 0.6))) * smoothstep(0.0, 0.25, y);
  // Transmission: three rings rising from the station, 6 m/s, widening as they climb, gone by 34 m.
  float rings = 0.0;
  for (int i = 0; i < 3; i++) {
    float yr = mod(uTime * 6.0 + float(i) * 11.3, 34.0);
    float r = 0.28 + yr * 0.045;
    float a = (1.0 - yr / 34.0) * smoothstep(0.0, 1.5, yr);
    float th = max(0.012, px * 0.9);
    float band = exp(-pow((y - yr) / th, 2.0));
    float span = 1.0 - smoothstep(r - px * 1.5, r, ax);
    float edge = exp(-pow((ax - r) / max(0.03, px * 1.6), 2.0));
    rings += band * (span * 0.4 + edge * 1.8) * a;
  }
  // A survey scale up the foot: a tick every metre to 8 m (longer every second), on one side.
  float tk = 0.0;
  if (y < 8.2 && x > 0.0) {
    float m = fract(y + 0.5) - 0.5;
    float len = mod(floor(y + 0.5), 2.0) < 0.5 ? 0.32 : 0.18;
    tk = exp(-pow(m / max(0.01, px * 0.7), 2.0)) * (1.0 - smoothstep(len - px, len, x)) * 0.55;
  }
  // Colour: earthlight; the next station in sunlight (warm at the foot, amber up the beam).
  vec3 earth = vec3(0.61, 0.76, 1.0) * mix(1.0, 0.55, uFound);
  vec3 sun = mix(vec3(1.0, 0.42, 0.17), vec3(1.0, 0.76, 0.48), smoothstep(0.0, 30.0, y));
  vec3 col = mix(earth, sun, uNext);
  float a = (core * 0.95 + halo) * fade + rings * (0.9 + 0.4 * uNext) + tk;
  gl_FragColor = vec4(col * a * uFade, 1.0);
}`

const tmp = new THREE.Vector3()

export function SignalBeam({ id, index }: { id: string; index: number }) {
  const ribbon = useRef<THREE.Mesh>(null)
  const label = useRef<THREE.Sprite>(null)
  const discovered = useInteraction((s) => s.discovered.includes(id))
  const next = useWaypoint((s) => s.next === index)
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uFade: { value: 1 },
          uNext: { value: 0 },
          uFound: { value: 0 },
          uW: { value: 3 },
          uPx: { value: 0.01 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  )
  // The label: drawn into a canvas in the site's typefaces (redrawn when the fonts arrive, and when the
  // station is found or becomes the next).
  const tag = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1024
    canvas.height = 256
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true, sizeAttenuation: false, toneMapped: false })
    return { canvas, tex, spriteMat }
  }, [])
  useEffect(() => {
    let live = true
    const draw = () => {
      if (!live) return
      const g = tag.canvas.getContext('2d')!
      const { width: W, height: Hh } = tag.canvas
      g.clearRect(0, 0, W, Hh)
      const num = String(index).padStart(2, '0')
      const warm = next
      // A hairline from the beam to the text, a dot where it meets the beam.
      g.fillStyle = warm ? '#ff7a3d' : '#9cc2ff'
      g.beginPath()
      g.arc(9, Hh / 2, 8, 0, Math.PI * 2)
      g.fill()
      g.fillRect(9, Hh / 2 - 1.5, 54, 3)
      g.shadowColor = 'rgba(0, 0, 0, 0.75)'
      g.shadowBlur = 18
      // The number, in mono; the name below it in the display serif's italic.
      g.font = `500 46px 'Geist Mono Variable', ui-monospace, monospace`
      g.textBaseline = 'alphabetic'
      g.fillText(num, 80, Hh / 2 - 22)
      g.fillStyle = 'rgba(239, 233, 223, 0.7)'
      const kicker = warm ? 'Next signal' : discovered ? 'Station' : 'Signal'
      g.fillText(`—  ${kicker.toUpperCase()}`, 80 + g.measureText(num).width + 18, Hh / 2 - 22)
      // the name in comic lettering, with a coloured drop (styles/comic.css)
      g.font = `400 116px 'Bangers', Impact, sans-serif`
      const name = (discovered || warm ? STATIONS[index].title : 'Undiscovered').toUpperCase()
      // (a found station's name as its word logo: one letter a symbol of the word, content/wordGlyphs.ts)
      const word = discovered || warm
      drawWord(g, name, 82, Hh / 2 + 90, 116, W - 96, warm ? '#ff5b4a' : '#1b1d2e', word)
      drawWord(g, name, 76, Hh / 2 + 84, 116, W - 96, discovered || warm ? '#f7f0dd' : 'rgba(247, 240, 221, 0.62)', word)
      tag.tex.needsUpdate = true
    }
    draw()
    void document.fonts?.ready.then(draw)
    void document.fonts?.load(`400 116px 'Bangers'`).then(draw)
    return () => {
      live = false
    }
  }, [tag, index, discovered, next])
  useEffect(
    () => () => {
      mat.dispose()
      tag.tex.dispose()
      tag.spriteMat.dispose()
    },
    [mat, tag],
  )

  useFrame(({ clock, camera, size }) => {
    const r = ribbon.current,
      l = label.current
    if (!r || !l) return
    const d = camera.position.distanceTo(STATION_POS[index])
    // Face the camera, turning about the station's up (the ribbon's parent is the station's frame).
    tmp.copy(camera.position)
    r.parent!.worldToLocal(tmp)
    r.rotation.y = Math.atan2(tmp.x - AT.x, tmp.z - AT.z)
    // About a pixel, in metres, at this distance; the ribbon wide enough for the halo and the rings.
    const cam = camera as THREE.PerspectiveCamera
    const px = (2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / Math.max(1, size.height)
    const w = Math.max(3.4, px * 30)
    r.scale.x = w
    const u = mat.uniforms
    u.uW.value = w
    u.uPx.value = px
    u.uTime.value = clock.elapsedTime + index * 1.7
    u.uFound.value += ((discovered ? 1 : 0) - u.uFound.value) * 0.05
    u.uNext.value += ((next ? 1 : 0) - u.uNext.value) * 0.08
    // ("View the Work": the signal steps aside, out of the page's type; the rover arriving: it fades.)
    const k = (mat.userData.tourK as number | undefined) ?? 1
    mat.userData.tourK = k + ((useTour.getState().mode === 'work' ? 0 : 1) - k) * 0.08
    const fade = (stationGlow.beam[index] ?? 1) * mat.userData.tourK
    u.uFade.value = fade
    // The label: a constant size on screen; out up close (the hologram's) and beyond ~260 m.
    const near = THREE.MathUtils.smoothstep(d, 12, 22) // (out up close: the hologram guide takes over)
    const far = 1 - THREE.MathUtils.smoothstep(d, 200, 280)
    tag.spriteMat.opacity = fade * near * far
    // (without size attenuation a sprite's scale is in view units: ~0.06 is ~5% of the view's height)
    l.scale.set(0.42, 0.105, 1)
  })

  return (
    <group position={AT}>
      <mesh ref={ribbon} material={mat} position={[0, H / 2, 0]} renderOrder={4} frustumCulled={false}>
        <planeGeometry args={[1, H]} />
      </mesh>
      <sprite ref={label} material={tag.spriteMat} position={[0, LABEL_Y, 0]} center={new THREE.Vector2(0, 0.5)} renderOrder={5} />
    </group>
  )
}

/** Draws a word in the current font at (x, baseline y), its key letter swapped for its symbol (if `logo`), squeezed
 *  to `max` wide as fillText would. */
function drawWord(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, max: number, color: string, logo: boolean) {
  const parts = logo ? splitWord(text) : [text]
  const cap = size * 0.7
  const k = cap / 24
  const width = (p: (typeof parts)[number]) => (typeof p === 'string' ? g.measureText(p).width : (GLYPHS[p.glyph].w + 3) * k + size * 0.06)
  const total = parts.reduce((a, p) => a + width(p), 0)
  const sx = total > max ? max / total : 1
  g.save()
  g.translate(x, y)
  g.scale(sx, 1)
  g.fillStyle = g.strokeStyle = color
  let cx = 0
  for (const p of parts) {
    if (typeof p === 'string') g.fillText(p, cx, 0)
    else {
      const gl = GLYPHS[p.glyph]
      g.save()
      g.translate(cx + size * 0.03 + 1.5 * k, -cap)
      g.transform(1, 0, -0.14, 1, 0, 0) // (the lettering's lean)
      g.scale(k, k)
      g.lineWidth = 3.6
      g.lineCap = g.lineJoin = 'round'
      for (const d of gl.fill ?? []) g.fill(new Path2D(d))
      for (const d of gl.stroke ?? []) g.stroke(new Path2D(d))
      g.globalAlpha *= 0.3
      for (const d of gl.faint ?? []) g.stroke(new Path2D(d))
      g.restore()
    }
    cx += width(p)
  }
  g.restore()
}
