/**
 * The P's stars wander: the figure holds for P_HOLD seconds, then its stars leave one by one and float
 * across the sky on slow curving paths (like astronauts drifting on a tether-less spacewalk), and about two
 * minutes later come home one by one and the P holds again. Every cycle is new: its own departure and
 * arrival order and its own paths, from a random seed per session and the cycle's number.
 *
 * Pure and time-based: a star's place is a function of the time alone (no state carried frame to frame),
 * so the motion is the same at any frame rate. Places are (elevation, azimuth from Earth's), in degrees.
 *
 * Each path is a chordal Catmull–Rom spline (smooth in direction and speed through its waypoints, with no
 * loops or cusps) from home through a few random waypoints and back home, run on a smootherstep clock, so a
 * star eases away from rest and eases back into place.
 */
export const P_HOLD = 10
export const P_WANDER = 120
export const P_CYCLE = P_HOLD + P_WANDER
/** Seconds between one star leaving and the next (and between arrivals). */
const STAGGER_OUT = 2.2
const STAGGER_IN = 2.2
/** When the last one is home, before the cycle ends (it settles, then the P holds). */
const SETTLE = 2
const WAYPOINTS = 3

type Pt = [number, number]

function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const shuffle = (n: number, r: () => number) => {
  const a = [...Array(n).keys()]
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

interface StarPath {
  t0: number // leaves (s into the cycle)
  t1: number // home again
  pts: Pt[] // with a phantom point at each end
  knots: number[]
  wob: [number, number, number, number] // the float's slow sway: amplitudes and phases
}

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10)

/** Barry–Goldman evaluation of a non-uniform Catmull–Rom segment between p1 and p2. */
function catmull(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t0: number, t1: number, t2: number, t3: number, t: number, out: Pt) {
  for (let k = 0; k < 2; k++) {
    const a1 = ((t1 - t) * p0[k] + (t - t0) * p1[k]) / (t1 - t0)
    const a2 = ((t2 - t) * p1[k] + (t - t1) * p2[k]) / (t2 - t1)
    const a3 = ((t3 - t) * p2[k] + (t - t2) * p3[k]) / (t3 - t2)
    const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0)
    const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1)
    out[k] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1)
  }
  return out
}

export class WanderingP {
  private cycle = -1
  private paths: StarPath[] = []
  constructor(
    readonly home: Pt[],
    readonly seed = Math.floor(Math.random() * 2 ** 31),
  ) {}

  private plan(cycle: number) {
    this.cycle = cycle
    const r = mulberry32(this.seed ^ Math.imul(cycle + 1, 0x9e3779b1))
    const n = this.home.length
    const outOrder = shuffle(n, r),
      inOrder = shuffle(n, r)
    // The whole figure drifts one general way this cycle (east or west, up or down), each star its own line.
    const sweep = (r() < 0.5 ? -1 : 1) * (25 + r() * 35)
    const lift = (r() - 0.5) * 16
    this.paths = this.home.map((h, i) => {
      const pts: Pt[] = [h]
      let prev = h
      for (let k = 1; k <= WAYPOINTS; k++) {
        const f = Math.sin((k / (WAYPOINTS + 1)) * Math.PI) // (farthest out mid-way)
        const el = Math.min(62, Math.max(10, h[0] + lift * f + (r() - 0.5) * 34 * f))
        const az = h[1] + sweep * f + (r() - 0.5) * 70 * f
        // (not a hairpin: each waypoint at least a few degrees on from the last)
        const p: Pt = [el, az]
        if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 4) p[1] += 6
        pts.push(p)
        prev = p
      }
      pts.push(h)
      // Phantom ends, mirrored, so the curve leaves and arrives along its first and last chords.
      const a = pts[0],
        b = pts[1],
        y = pts[pts.length - 2],
        z = pts[pts.length - 1]
      pts.unshift([2 * a[0] - b[0], 2 * a[1] - b[1]])
      pts.push([2 * z[0] - y[0], 2 * z[1] - y[1]])
      // Chordal knots (t_{i+1} − t_i = |p_{i+1} − p_i|): no cusps, no overshoot loops.
      const knots = [0]
      for (let k = 1; k < pts.length; k++) knots.push(knots[k - 1] + Math.max(1e-3, Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])))
      return {
        t0: P_HOLD + outOrder.indexOf(i) * STAGGER_OUT,
        t1: P_CYCLE - SETTLE - inOrder.indexOf(i) * STAGGER_IN,
        pts,
        knots,
        wob: [0.6 + r() * 0.9, 0.6 + r() * 0.9, r() * 6.283, r() * 6.283],
      }
    })
  }

  /** Star i's place at time t (s since the wandering began), into out: [elevation, azimuth from Earth's]. */
  at(i: number, t: number, out: Pt): Pt {
    const h = this.home[i]
    const c = Math.floor(t / P_CYCLE)
    if (c < 0) return ((out[0] = h[0]), (out[1] = h[1]), out)
    if (c !== this.cycle) this.plan(c)
    const p = this.paths[i]
    const tc = t - c * P_CYCLE
    if (tc <= p.t0 || tc >= p.t1) return ((out[0] = h[0]), (out[1] = h[1]), out)
    const u = (tc - p.t0) / (p.t1 - p.t0)
    const { pts, knots } = p
    // Along the real stretch, knots[1] … knots[n−2] (the phantoms only shape the ends).
    const s = knots[1] + smoother(u) * (knots[knots.length - 2] - knots[1])
    let k = 1
    while (k < knots.length - 3 && s > knots[k + 1]) k++
    catmull(pts[k - 1], pts[k], pts[k + 1], pts[k + 2], knots[k - 1], knots[k], knots[k + 1], knots[k + 2], s, out)
    // The float's sway: a slow lazy wobble, nothing at either end.
    const env = Math.sin(u * Math.PI) ** 2
    out[0] += p.wob[0] * env * Math.sin(tc * 0.21 + p.wob[2])
    out[1] += p.wob[1] * env * Math.sin(tc * 0.17 + p.wob[3])
    return out
  }
}
