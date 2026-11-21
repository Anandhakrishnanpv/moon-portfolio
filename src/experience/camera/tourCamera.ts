import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { SITES } from '../stations/Sites'
import { STATION_FRAME, stationLocal } from '../stations/stationPlace'
import { arcDistance, CENTRE, keepAbove } from '../world/planet'

/**
 * The "View the Work" camera (systems/tour/tour.ts): one composed shot per stop — the opening over the
 * lander, then each station with its mission site — and, between them, a flight along the moon's curve
 * that climbs with the distance (a hop for neighbours, a soaring arc across the valley for the far ones).
 *
 * Each shot frames the station and its site side-on, the subject pushed to the side opposite the text
 * (the page alternates: even sections' text on the left, odd on the right), or, on narrow screens where
 * the text sits below, high in the frame. The camera eases toward the wanted pose, so scrolling in steps
 * (a wheel, a key) still glides.
 */

export type TourLayout = 'side' | 'stack'

/**
 * Where the tour is looking: the sky (always daytime over the focus: world/skyFrame.ts) and the shadow
 * map follow this instead of the rover while the tour has the camera, so every station is in sunlight.
 */
export const tourFocus = new THREE.Vector3(0, 0, 0)
interface Shot {
  pos: THREE.Vector3
  target: THREE.Vector3
}

const up = new THREE.Vector3()
const fwd = new THREE.Vector3()
const right = new THREE.Vector3()

/** Stop k (0 the opening, 1–7 the sections: the stations of the same index) as a shot. */
function shot(k: number, layout: TourLayout, out: Shot): Shot {
  const i = Math.min(k, STATIONS.length - 1)
  const st = STATIONS[i]
  const f = STATION_FRAME[i]
  const last = k === STATIONS.length - 1
  // What to frame: the station and its site (or, at the opening, the lander).
  const at: [number, number] = k === 0 ? (st.landmark?.offset ?? [6, -5]) : (SITES[st.id]?.at ?? [8, 0])
  const len = Math.hypot(at[0], at[1]) || 1
  const sx = at[0] / len,
    sz = at[1] / len
  const ch = k === 0 ? 2.6 : 1.4
  const c = stationLocal(i, at[0] * 0.45, ch, at[1] * 0.45, out.target)
  // Side-on: perpendicular to the station–site line (alternating sides so successive shots differ).
  const side = k % 2 ? 1 : -1
  const nx = -sz * side,
    nz = sx * side
  const dist = k === 0 ? 17 : last ? 20 : 13.5
  const h = k === 0 ? 2.4 : last ? 9 : 4.2
  stationLocal(i, at[0] * 0.45 + nx * dist - sx * 2.5, h, at[1] * 0.45 + nz * dist - sz * 2.5, out.pos)
  // Compose: the subject away from the text.
  up.copy(f.up)
  fwd.copy(c).sub(out.pos).normalize()
  right.crossVectors(fwd, up).normalize()
  if (layout === 'side') {
    const textLeft = k % 2 === 0
    out.target.addScaledVector(right, (textLeft ? -1 : 1) * dist * 0.24)
  } else out.target.addScaledVector(up, -dist * 0.16)
  if (last) out.target.addScaledVector(up, 2.5) // (the closing: more sky, the horizon low)
  return out
}

const A: Shot = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
const B: Shot = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
const da = new THREE.Vector3()
const db = new THREE.Vector3()
const q = new THREE.Quaternion()
const qa = new THREE.Quaternion()

/** p on the path from a to b at e: along the sphere, radius lerped, lifted by `lift` mid-way. */
function arc(a: THREE.Vector3, b: THREE.Vector3, e: number, lift: number, out: THREE.Vector3) {
  da.copy(a).sub(CENTRE)
  db.copy(b).sub(CENTRE)
  const ra = da.length(),
    rb = db.length()
  da.divideScalar(ra)
  db.divideScalar(rb)
  q.setFromUnitVectors(da, db)
  qa.identity().slerp(q, e)
  return out
    .copy(da)
    .applyQuaternion(qa)
    .multiplyScalar(ra + (rb - ra) * e + lift * Math.sin(Math.PI * e))
    .add(CENTRE)
}

export class TourCamera {
  pos = new THREE.Vector3()
  target = new THREE.Vector3()
  private want = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  private from = { pos: new THREE.Vector3(), target: new THREE.Vector3() }
  private p = 0 // the progress the camera is at: eased toward the page's, so the camera stays on the path
  private enter = 1 // 0…1: blending in from where the camera was when the tour took it
  private live = false

  /** Start from wherever the camera is (entering the tour from the game). */
  reset(cam: THREE.Camera, target: THREE.Vector3) {
    this.from.pos.copy(cam.position)
    this.from.target.copy(target)
    this.enter = 0
    this.live = false
  }
  stop() {
    this.live = false
  }

  update(cam: THREE.PerspectiveCamera, progress: number, layout: TourLayout, dt: number) {
    const n = STATIONS.length - 1
    const goal = THREE.MathUtils.clamp(progress, 0, n)
    if (!this.live) {
      this.p = goal
      this.live = true
    }
    // Ease the progress, not the position: however far the page jumps, the camera flies the path (a
    // straight line between two far stops would cut through the moon). At most ~1.4 stops a second.
    const step = (goal - this.p) * (1 - Math.exp(-dt * 2.6))
    this.p += THREE.MathUtils.clamp(step, -1.4 * dt, 1.4 * dt)
    const k = Math.min(Math.floor(this.p), n - 1)
    const t = this.p - k
    shot(k, layout, A)
    shot(k + 1, layout, B)
    const e = t * t * (3 - 2 * t)
    const lift = Math.min(70, arcDistance(A.pos, B.pos) * 0.32)
    arc(A.pos, B.pos, e, lift, this.want.pos)
    arc(A.target, B.target, e, lift * 0.55, this.want.target)
    if (this.enter < 1) {
      // From the game's camera into the tour: along the arc too, over ~1.6 s.
      this.enter = Math.min(1, this.enter + dt / 1.6)
      const w = 1 - (1 - this.enter) ** 3
      const lift2 = Math.min(60, arcDistance(this.from.pos, this.want.pos) * 0.3)
      arc(this.from.pos, this.want.pos, w, lift2, this.pos)
      arc(this.from.target, this.want.target, w, lift2 * 0.5, this.target)
    } else {
      this.pos.copy(this.want.pos)
      this.target.copy(this.want.target)
    }
    keepAbove(this.pos, 1.6)
    cam.position.copy(this.pos)
    dirUp(this.pos, cam.up)
    cam.lookAt(this.target)
    tourFocus.copy(this.target)
  }
}

function dirUp(p: THREE.Vector3, out: THREE.Vector3) {
  return out.copy(p).sub(CENTRE).normalize()
}
