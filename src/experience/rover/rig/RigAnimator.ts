import * as THREE from 'three'
import { DishBrain, HandsBrain, MastBrain, toAim, type PointOfInterest } from './behaviours'
import type { RoverRig } from '../Rover'
import { skyFrame } from '../../world/skyFrame'
import { scatter } from '../../terrain/rockScatter'

const POI_RANGE = 25 // m: boulders the camera may turn to study
const POI_MIN = 1.0 // m: big enough to be worth a look

/**
 * Drives the rover's mechanisms from their behaviours (behaviours.ts): the dish, the camera mast and the
 * astronaut's hands. Everything is computed in the rover's own frame (`frame`: +x forward, metres).
 */
/** The driver's inputs as the hands feel them (smoothed), for the seated astronaut (SeatedAstronaut.tsx). */
export const driver = { steer: 0, throttle: 0, speed: 0 }
const HAND_YAW = (11 * Math.PI) / 180 // (behaviours.ts HandsBrain: yaw = steer · 11°)
const HAND_PITCH = (8 * Math.PI) / 180 // (pitch = −throttle · 8° + idle)

export class RigAnimator {
  readonly dish: DishBrain
  readonly mast = new MastBrain()
  readonly hands = new HandsBrain()
  private dishRest: { az: number; el: number }
  private tiltAxis: THREE.Vector3
  private headM: THREE.Vector3
  private earth = new THREE.Vector3()
  private q = new THREE.Quaternion()
  private up = new THREE.Vector3(0, 1, 0)
  private boulders: { key: string; at: THREE.Vector3 }[] = []
  private cell = ''

  constructor(
    private rig: RoverRig,
    scale: number,
  ) {
    this.dishRest = toAim(rig.dish.boresight)
    // Tilt axis: horizontal, square to the dish's rest heading; a positive turn about it raises the aim.
    const hd = new THREE.Vector3(rig.dish.boresight.x, 0, rig.dish.boresight.z)
    if (hd.lengthSq() < 1e-6) hd.set(1, 0, 0)
    this.tiltAxis = hd.normalize().cross(this.up).normalize()
    this.dish = new DishBrain(this.dishRest)
    this.dish.minEl = clearanceTable(rig, this.dishRest, this.tiltAxis, this.up)
    if (import.meta.env.DEV) Object.assign(window, { __dish: this.dish }) // (QA: scripts/qa/dish.js)
    this.headM = rig.mast.head.clone().multiplyScalar(scale)
  }

  /**
   * `frame`: the rover's frame in the world. `speed` m/s; `steer` −1…1 (left positive) as the wheels
   * are steered; `throttle` −1…1 as the driver pushes (−1 also for braking).
   */
  update(dt: number, frame: THREE.Object3D, speed: number, steer: number, throttle: number) {
    frame.getWorldQuaternion(this.q)
    const toLocal = this.q.invert()

    // Dish.
    this.earth.copy(skyFrame.earth).applyQuaternion(toLocal)
    const aim = this.dish.update(dt, this.earth, speed)
    this.rig.dish.yaw.quaternion.setFromAxisAngle(this.up, aim.az - this.dishRest.az)
    this.rig.dish.tilt.quaternion.setFromAxisAngle(this.tiltAxis, aim.el - this.dishRest.el)

    // Camera mast.
    const look = this.mast.update(dt, speed, steer, () => this.pois(frame))
    this.rig.mast.pan.rotation.y = look.pan
    this.rig.mast.tilt.rotation.z = look.tilt

    // Hands.
    const h = this.hands.update(dt, steer, throttle)
    for (const w of [this.rig.hands.left, this.rig.hands.right]) w.rotation.set(h.roll, h.yaw, h.pitch)
    // The hand controller: rolled as the driver steers (a yoke: turning left drops its left end), tipped
    // forward as they push on and back as they brake. The driver's hands follow it (SeatedAstronaut.tsx).
    driver.steer = h.yaw / HAND_YAW
    driver.throttle = -h.pitch / HAND_PITCH
    driver.speed = speed
    this.rig.yoke.pivot.rotation.set(-driver.steer * 0.42, 0, -driver.throttle * 0.1)
  }

  /** Big boulders within reach of the camera, relative to its head, in the rover frame. */
  private pois(frame: THREE.Object3D): PointOfInterest[] {
    const p = frame.getWorldPosition(new THREE.Vector3())
    const c = p.clone().divideScalar(32).round().multiplyScalar(32)
    const key = `${c.x},${c.y},${c.z}`
    if (key !== this.cell) {
      this.cell = key
      this.boulders = scatter(c, [], POI_MIN)
        .flat()
        .filter((r) => r.d >= POI_MIN && Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z) < 60)
        .map((r) => ({ key: `${r.x.toFixed(2)},${r.y.toFixed(2)},${r.z.toFixed(2)}`, at: new THREE.Vector3(r.x, r.y, r.z) }))
    }
    const out: PointOfInterest[] = []
    for (const b of this.boulders) {
      if (b.at.distanceToSquared(p) > POI_RANGE * POI_RANGE) continue
      out.push({ key: b.key, at: frame.worldToLocal(b.at.clone()).sub(this.headM) })
    }
    return out
  }
}

/**
 * The dish's keep-out: for each azimuth (2° bins), the lowest elevation at which no point of the bowl comes
 * within 2 cm of the seated astronaut or the seat (boxes measured from the model: helmet, part 41; seat,
 * parts 3, 56, 58). The bowl is sampled from its own geometry and turned exactly as update() turns it.
 */
function clearanceTable(rig: RoverRig, rest: { az: number; el: number }, tiltAxis: THREE.Vector3, up: THREE.Vector3) {
  const KEEP = new THREE.Box3(new THREE.Vector3(-0.154, 0.15, -0.075), new THREE.Vector3(-0.012, 0.365, 0.072)).expandByScalar(0.02)
  // (the yaw pivot's position in model units; the tilt pivot sits at the same point within it)
  const pivot = rig.dish.yaw.position.clone()
  const pts: THREE.Vector3[] = []
  rig.dish.tilt.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.geometry) return
    const pos = m.geometry.attributes.position
    const step = Math.max(1, Math.floor(pos.count / 160))
    m.updateMatrix()
    for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrix))
  })
  const qy = new THREE.Quaternion(),
    qt = new THREE.Quaternion(),
    p = new THREE.Vector3()
  const hits = (az: number, el: number) => {
    qy.setFromAxisAngle(up, az - rest.az)
    qt.setFromAxisAngle(tiltAxis, el - rest.el)
    for (const v of pts) {
      p.copy(v).applyQuaternion(qt).applyQuaternion(qy).add(pivot)
      if (KEEP.containsPoint(p)) return true
    }
    return false
  }
  const N = 180
  const table = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const az = (i / N) * Math.PI * 2
    let el = THREE.MathUtils.degToRad(8)
    while (el < THREE.MathUtils.degToRad(85) && hits(az, el)) el += THREE.MathUtils.degToRad(2)
    table[i] = el
  }
  return (az: number) => {
    const a = ((az % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
    const i = Math.round((a / (Math.PI * 2)) * N) % N
    // (the worse of the two neighbouring bins: a margin between them)
    return Math.max(table[i], table[(i + 1) % N], table[(i + N - 1) % N])
  }
}
