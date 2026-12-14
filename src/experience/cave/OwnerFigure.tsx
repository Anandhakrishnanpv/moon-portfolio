import { useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { asset } from '../../utils/asset'
import { FIGURE_AT, FIGURE_HEIGHT, FIGURE_YAW } from './figurePlace'

/**
 * The owner, as a hologram, in the Heart Hall: the dotted figure of the owner's earlier project's About page
 * (space_xp, "ORBIT"), 70 000 points (public/models/figure/owner-dots.bin, scripts/figure-build.mjs), standing
 * ~9.5 m tall on the machine's emitter under the Heart (figurePlace.ts, HoloMachine.tsx), turning slowly round.
 * Projected light: cyan-white, scan lines running up it, a flicker now and then, its feet fading into the beam;
 * its dots shimmer, and a few at a time drift up off it and come home. One draw call (additive points, no depth
 * write), its motion all on the GPU.
 */
const URL = asset('models/figure/owner-dots.bin')

const vert = /* glsl */ `
attribute float aTone;
attribute float aBright;
uniform float uTime;
uniform float uScale;
uniform float uHeight;
varying vec3 vCol;
varying float vA;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float id = float(gl_VertexID);
  float r = h1(id), r2 = h1(id + 7.31);
  vec3 p = position * uHeight;
  // breathing: the chest rises a touch, the whole figure sways slowly
  p.y *= 1.0 + 0.006 * sin(uTime * 0.9);
  p.x += sin(uTime * 0.35 + p.y * 0.08) * 0.12;
  // shimmer: each dot hangs on its own slow wobble
  p += vec3(sin(uTime * (0.6 + r) + r * 40.0), sin(uTime * (0.5 + r2) + r2 * 40.0), cos(uTime * (0.7 + r) + r2 * 30.0)) * 0.035;
  // a few drift up off it and come home (one in twelve, each on its own cycle)
  float cyc = fract(uTime * 0.045 + r * 9.0);
  float drift = step(0.917, r2) * smoothstep(0.0, 0.55, cyc) * (1.0 - smoothstep(0.55, 1.0, cyc));
  p += vec3(sin(r * 50.0) * 0.7, 1.4 + r * 2.2, cos(r * 50.0) * 0.7) * drift;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uScale * (0.045 + 0.03 * aBright) / -mv.z, 1.0, 4.0);
  // projected light: the cloud's own tones pulled to a cyan-white, scan lines running up, a flicker now and then
  vec3 cool = vec3(0.25, 0.75, 1.5), white = vec3(0.9, 1.25, 1.5), warm = vec3(1.1, 1.15, 1.2);
  vec3 c = aTone < 0.5 ? mix(cool, white, aTone * 2.0) : mix(white, warm, aTone * 2.0 - 1.0);
  float tw = 0.75 + 0.25 * sin(uTime * (1.5 + r * 2.0) + r * 60.0);
  float y = position.y; // (0 at the feet, 1 at the head)
  float scan = 0.7 + 0.3 * sin(y * 120.0 - uTime * 6.0) + 0.9 * smoothstep(0.96, 1.0, sin(y * 9.0 - uTime * 1.7));
  float flicker = 1.0 - 0.5 * step(0.985, fract(sin(floor(uTime * 12.0) * 7.13) * 43758.5));
  float feet = smoothstep(0.0, 0.08, y);
  vCol = c * (0.3 + 0.8 * aBright) * tw * scan * flicker * (0.35 + 0.65 * feet);
  vA = 1.0 - drift * 0.5;
}`
const frag = /* glsl */ `
varying vec3 vCol;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.1, length(d)) * vA;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vCol * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

async function load(): Promise<THREE.BufferGeometry> {
  const buf = await (await fetch(URL)).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf, 4, n * 3), 3, true))
  geo.setAttribute('aTone', new THREE.BufferAttribute(new Uint8Array(buf, 4 + n * 6, n), 1, true))
  geo.setAttribute('aBright', new THREE.BufferAttribute(new Uint8Array(buf, 4 + n * 7, n), 1, true))
  return geo
}

/** `at`, `height` and `spin` place it: by default under the Heart (figurePlace.ts); the Hall of the Maker has its own,
 * ~40 m tall (temple/MakerHall.tsx). */
export function OwnerFigure({ at = FIGURE_AT, height = FIGURE_HEIGHT, spin = 0.12 }: { at?: [number, number, number]; height?: number; spin?: number } = {}) {
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null)
  useEffect(() => {
    let alive = true
    let g: THREE.BufferGeometry | null = null
    load()
      .then((x) => {
        g = x
        if (alive) setGeo(x)
        else x.dispose()
      })
      .catch(() => {})
    return () => {
      alive = false
      g?.dispose()
    }
  }, [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uScale: { value: 800 }, uHeight: { value: height } },
        vertexShader: vert,
        fragmentShader: frag,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [height],
  )
  useEffect(() => () => mat.dispose(), [mat])
  const pts = useMemo(() => {
    if (!geo) return null
    const p = new THREE.Points(geo, mat)
    // (its bounds: the figure's, padded for the dots that drift up off it)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5 * height, 0), 0.75 * height)
    p.userData.noCollide = true
    return p
  }, [geo, mat, height])
  useFrame(({ clock, size, camera, gl }) => {
    mat.uniforms.uTime.value = clock.elapsedTime
    // (dots sized in metres: the drawing buffer's height over the view's tangent)
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 50
    mat.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan((fov * Math.PI) / 360))
    if (pts) pts.rotation.y = FIGURE_YAW + clock.elapsedTime * spin
  })
  if (!pts) return null
  return <primitive object={pts} position={at} />
}
