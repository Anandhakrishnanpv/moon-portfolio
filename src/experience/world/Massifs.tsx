import { useMemo } from 'react'
import * as THREE from 'three'
import { hash2, MOON_RADIUS } from '../terrain/heightfield'
import { revealUniforms } from '../reveal/reveal'
import { LOOK } from './look'

/**
 * The valley's walls: a ring of massifs 9–14 km out, beyond the drivable map, rising up to ~2 km — as
 * the massifs stand round Apollo 17's Taurus-Littrow valley. They give the view the depth a bare horizon
 * lacks: the Moon's curvature hides flat ground past ~2.5 km, but these stand well above it.
 *
 * One mesh (a polar grid: around × outward), lit by the Sun and the sky fill like the ground, with
 * distance haze laid over it in the shader — more at the foot than on the sunlit peaks, so the ranges
 * stand in layers. Drawn without the scene's own haze (which at 10 km would hide them).
 */
const AROUND = 540
const OUT = 28
const R0 = 9000 // m: the foot of the slopes
const R1 = 14500 // m: the far side of the range

function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y)
  const fx = x - xi,
    fy = y - yi
  const u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy)
  const a = hash2(xi, yi, s),
    b = hash2(xi + 1, yi, s),
    c = hash2(xi, yi + 1, s),
    d = hash2(xi + 1, yi + 1, s)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

/** Height (m) of the range at angle `a` (rad) and distance `r` (m) from the valley's centre. */
function rangeHeight(a: number, r: number) {
  // The skyline: broad massifs and saddles round the ring (periodic in the angle, so it closes).
  const x = Math.cos(a) * 6,
    y = Math.sin(a) * 6
  const skyline = 0.35 + 0.65 * Math.pow(vnoise(x + 10, y + 10, 71) * 0.65 + vnoise(x * 2.3, y * 2.3, 72) * 0.35, 1.6)
  // Across the range: rising from the valley floor to the crest and falling away behind it.
  const t = (r - R0) / (R1 - R0)
  const crest = 0.35 + 0.15 * vnoise(x * 0.7, y * 0.7, 73)
  const profile = t < crest ? Math.sin(((t / crest) * Math.PI) / 2) ** 1.4 : Math.cos((((t - crest) / (1 - crest)) * Math.PI) / 2) ** 0.8
  // Ridges and gullies down the slopes (ridged noise), for light and shadow.
  const px = Math.cos(a) * r * 0.0016,
    py = Math.sin(a) * r * 0.0016
  const ridge = 1 - Math.abs(vnoise(px, py, 74) * 2 - 1)
  const fine = vnoise(px * 3.1, py * 3.1, 75)
  return 2200 * skyline * profile * (0.82 + 0.13 * ridge + 0.05 * fine)
}

export function Massifs() {
  const geo = useMemo(() => {
    const pos = new Float32Array((AROUND + 1) * (OUT + 1) * 3)
    let k = 0
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2
      for (let j = 0; j <= OUT; j++) {
        const t = j / OUT
        const r = R0 + (R1 - R0) * t ** 0.8
        const x = Math.cos(a) * r,
          z = Math.sin(a) * r
        // (Sunk by the Moon's curvature, like the ground; the foot starts below the valley floor.)
        pos[k++] = x
        pos[k++] = rangeHeight(a, r) - 40 - (x * x + z * z) / (2 * MOON_RADIUS)
        pos[k++] = z
      }
    }
    const idx: number[] = []
    for (let i = 0; i < AROUND; i++)
      for (let j = 0; j < OUT; j++) {
        const p = i * (OUT + 1) + j,
          q = p + OUT + 1
        idx.push(p, p + 1, q, q, p + 1, q + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }, [])

  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 0.985, 0.955).multiplyScalar(0.11), roughness: 1, metalness: 0, fog: false, side: THREE.DoubleSide })
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uHaze = { value: LOOK.haze }
      shader.uniforms.uReveal = revealUniforms.uRevealSky
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vH;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = position.y;')
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vH;\nuniform vec3 uHaze;\nuniform float uReveal;')
        .replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
// Aerial perspective: thick at the foot, thinner up on the peaks.
float haze = mix(0.62, 0.3, smoothstep(0.0, 1800.0, vH));
gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze * 1.15, haze) * uReveal;`,
        )
    }
    m.customProgramCacheKey = () => 'massifs-v1'
    return m
  }, [])

  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={-1} />
}
