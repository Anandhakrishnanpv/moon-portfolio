import * as THREE from 'three'
import { heightAtDir, PLANET_R } from '../../experience/terrain/heightfield'
import { N, SHAPE, STEP, TRACK_LENGTH } from './trackShape'
export { HALF_W, N, TRACK_CENTRE_CHART, TRACK_LENGTH, TRACK_WIDTH, trackDir } from './trackShape'

/**
 * The Moon Rally's circuit (experience/race/Race.tsx): a closed loop on the far side of the little moon,
 * ~1.2 km round, 16 m wide — a long start straight, a fast sweeper, a chicane, a hairpin, esses and a long
 * left-hander onto the back straight. Its shape is in trackShape.ts; the ground grades the road level across
 * and smooth along it (terrain/heightfield.ts). Here: the centreline on the ground, its frames and
 * curvature, and where any point is along it.
 */
const CENTRE_W = new THREE.Vector3(0, -PLANET_R, 0)
/** World point on the ground (plus `lift`) along unit direction d. */
export function groundAlong(d: THREE.Vector3, lift = 0, out = new THREE.Vector3(), minFeature = 0.45) {
  return out.copy(d).multiplyScalar(PLANET_R + heightAtDir(d.x, d.y, d.z, minFeature) + lift).add(CENTRE_W)
}

/** Per sample: e, s (m about the centre), curvature (1/m, + left), and the world point, tangent, side (right), up. */
export const LINE = {
  e: new Float32Array(N),
  s: new Float32Array(N),
  k: new Float32Array(N),
  p: [] as THREE.Vector3[],
  t: [] as THREE.Vector3[],
  r: [] as THREE.Vector3[],
  u: [] as THREE.Vector3[],
}
{
  LINE.e.set(SHAPE.e)
  LINE.s.set(SHAPE.s)
  for (let i = 0; i < N; i++) {
    LINE.p.push(groundAlong(SHAPE.d[i]))
    LINE.u.push(SHAPE.d[i].clone())
  }
  for (let i = 0; i < N; i++) {
    const a = LINE.p[(i - 1 + N) % N],
      b = LINE.p[(i + 1) % N]
    const t = b.clone().sub(a)
    t.addScaledVector(LINE.u[i], -t.dot(LINE.u[i])).normalize()
    LINE.t.push(t)
    LINE.r.push(new THREE.Vector3().crossVectors(t, LINE.u[i]).normalize())
  }
  for (let i = 0; i < N; i++) {
    // signed curvature from the heading change over ±4 m (left positive)
    const a = (i - 4 + N) % N,
      b = (i + 4) % N
    const ha = Math.atan2(LINE.s[a] - LINE.s[(a - 1 + N) % N], LINE.e[a] - LINE.e[(a - 1 + N) % N])
    const hb = Math.atan2(LINE.s[b] - LINE.s[(b - 1 + N) % N], LINE.e[b] - LINE.e[(b - 1 + N) % N])
    let dh = hb - ha
    while (dh > Math.PI) dh -= 2 * Math.PI
    while (dh < -Math.PI) dh += 2 * Math.PI
    LINE.k[i] = -dh / (8 * STEP) // (e east, s south: a turn toward −s is a left turn)
  }
}

/** Wraps a distance along the lap into [0, length). */
export const wrapS = (s: number) => ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH
const idx = (s: number) => ((Math.round(wrapS(s) / STEP) % N) + N) % N
/** The centreline at distance s: point, tangent, right, up, curvature (interpolated where it matters). */
export function at(s: number, out: { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3 }) {
  const x = wrapS(s) / STEP
  const i = Math.floor(x) % N,
    j = (i + 1) % N,
    f = x - Math.floor(x)
  out.p.copy(LINE.p[i]).lerp(LINE.p[j], f)
  out.t.copy(LINE.t[i]).lerp(LINE.t[j], f).normalize()
  out.u.copy(LINE.u[i]).lerp(LINE.u[j], f).normalize()
  out.r.crossVectors(out.t, out.u).normalize()
  return out
}
export const curvature = (s: number) => LINE.k[idx(s)]

/**
 * Where world point p is on the circuit: its distance along the lap (searched near `hint` if given, else
 * everywhere) and its offset to the right of the centreline (m).
 */
export function project(p: THREE.Vector3, hint = -1): { s: number; lat: number; dist: number } {
  let best = -1,
    bd = Infinity
  const scan = (i: number) => {
    const q = LINE.p[i]
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2
    if (d < bd) {
      bd = d
      best = i
    }
  }
  if (hint >= 0) {
    const c = idx(hint)
    for (let k = -40; k <= 40; k++) scan((c + k + N) % N)
    if (bd > 30 * 30) for (let i = 0; i < N; i += 2) scan(i)
  } else for (let i = 0; i < N; i += 2) scan(i)
  // refine between neighbours
  const i = best
  const t = LINE.t[i]
  const dx = p.x - LINE.p[i].x,
    dy = p.y - LINE.p[i].y,
    dz = p.z - LINE.p[i].z
  const along = dx * t.x + dy * t.y + dz * t.z
  const lat = dx * LINE.r[i].x + dy * LINE.r[i].y + dz * LINE.r[i].z
  return { s: wrapS(i * STEP + along), lat, dist: Math.sqrt(bd) }
}
