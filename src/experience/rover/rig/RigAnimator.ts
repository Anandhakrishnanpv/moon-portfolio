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
