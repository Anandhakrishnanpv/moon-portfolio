import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CENTRE } from '../world/planet'
import { chartToDir, R_IN, RHO_MAX } from './plan'

/**
 * The ground that is laid, not dug: the plaza's floor under the Throat, and the rim of the Heart's pit.
 */
export const PIT_R = 20 // m round the far pole: the Heart's pit (chamber 20 builds in it)

const P = (rho: number, th: number, r: number) => {
  const d = chartToDir(rho, th)
  return new THREE.Vector3(d[0] * r + CENTRE.x, d[1] * r + CENTRE.y, d[2] * r + CENTRE.z)
}
/** A grid over (rho, theta) → geometry; `keep(rhoMid, thMid)` decides each cell; `at(rho, th)` places it. */
function chartGrid(rhos: number[], ths: number[], keep: (r: number, t: number) => boolean, at: (r: number, t: number) => THREE.Vector3) {
  const pos: number[] = [],
    idx: number[] = []
  const NT = ths.length
  for (const r of rhos)
    for (const t of ths) {
      const p = at(r, t)
      pos.push(p.x, p.y, p.z)
    }
  for (let i = 0; i < rhos.length - 1; i++)
    for (let j = 0; j < NT - 1; j++) {
      if (!keep((rhos[i] + rhos[i + 1]) / 2, (ths[j] + ths[j + 1]) / 2)) continue
      const a = i * NT + j,
        b = a + 1,
        c = a + NT,
        d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // (normals out from the centre)
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  const p = g.getAttribute('position') as THREE.BufferAttribute
  const v = new THREE.Vector3(),
    w = new THREE.Vector3()
  let flip = 0
  for (let i = 0; i < Math.min(50, n.count); i++) {
    v.fromBufferAttribute(n, i)
    w.fromBufferAttribute(p, i).sub(CENTRE)
    flip += v.dot(w) < 0 ? 1 : -1
  }
  if (flip > 0) {
    const ix = g.index!.array as Uint32Array | Uint16Array
    for (let k = 0; k < ix.length; k += 3) {
      const t = ix[k + 1]
      ix[k + 1] = ix[k + 2]
      ix[k + 2] = t
    }
    g.computeVertexNormals()
  }
  return g
}
const range = (a: number, b: number, step: number) => {
  const out: number[] = []
  const n = Math.max(1, Math.round((b - a) / step))
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n)
  return out
}

export function buildGround() {
  const ths = range(0, 360, 1.5)
  // (the plaza's own floor, and the ring round the Heart's pit; the rest is the nest's rock: nest.ts)
  const plaza = chartGrid(range(0, 27, 1.35), ths, () => true, (r, t) => P(r, t, R_IN))
  const rim = chartGrid(range(RHO_MAX - PIT_R - 9, RHO_MAX - PIT_R, 1.5), ths, () => true, (r, t) => P(r, t, R_IN + 0.02))
  const ground = mergeGeometries([plaza.toNonIndexed(), rim.toNonIndexed()])!
  plaza.dispose()
  rim.dispose()
  const n = ground.getAttribute('position').count
  const shade = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    shade[i * 2] = 1
    shade[i * 2 + 1] = 0.12
  }
  ground.setAttribute('aShade', new THREE.BufferAttribute(shade, 2))
  const pos = new Float32Array(ground.getAttribute('position').array)
  const idx = new Uint32Array(pos.length / 3)
  for (let i = 0; i < idx.length; i++) idx[i] = i
  return { ground, groundCollider: { pos, idx } }
}
