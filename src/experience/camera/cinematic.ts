import * as THREE from 'three'
import { create } from 'zustand'
import { groundPoint, keepAbove } from '../world/planet'
import { skyFrame } from '../world/skyFrame'
import type { RoverPose } from '../rover/RoverVehicle'

/**
 * The cinematic camera (R, or View on a gamepad): a director that cuts between shots of the rover while
 * you keep driving, each shot moving on its own — tracking alongside, low from the front as it drives at
 * the lens, down by a wheel, orbiting, a crane rising away, a fixed fly-by it passes, a long telephoto,
 * against Earth, a drone overhead. Cuts every ~7 s, never the same shot twice in a row.
 */
export const useCinematic = create<{ on: boolean; toggle: () => void; prefer: string | null }>((set) => ({
  on: false,
  toggle: () => set((s) => ({ on: !s.on })),
  /** A shot to open with the next time it's switched on (a stunt jump asks for the fly-by). */
  prefer: null,
}))

type Frame = { f: THREE.Vector3; r: THREE.Vector3; up: THREE.Vector3; focus: THREE.Vector3; speed: number; earth: THREE.Vector3; earthFlat: THREE.Vector3 }
type Shot = {
  name: string
  fov: number
  /** Where the camera is and what it looks at, `u` 0…1 through the shot. `anchor` is set at the cut. */
  place: (k: Frame, u: number, pos: THREE.Vector3, aim: THREE.Vector3, anchor: THREE.Vector3) => void
  /** Set up a world-fixed anchor at the cut (fly-by). */
  start?: (k: Frame, anchor: THREE.Vector3) => void
  smooth?: number // how quickly the camera follows (1/s); default 5
}

const tmp = new THREE.Vector3()
// (Shots are given in the rover's local frame: f forward, r right, up the local vertical. The rover is
// 3.6 m long: distances suit that.)

const SHOTS: Shot[] = [
  {
    name: 'track-side',
    fov: 40,
    place: (k, u, p, a) => {
      p.copy(k.focus)
        .addScaledVector(k.r, 6.8)
        .addScaledVector(k.f, -2 + 4 * u)
        .addScaledVector(k.up, 0.1)
      a.copy(k.focus).addScaledVector(k.f, 1.2)
    },
  },
  {
    name: 'hero-front',
    fov: 34,
    place: (k, u, p, a) => {
      p.copy(k.focus)
        .addScaledVector(k.f, 12 - 3.5 * u)
        .addScaledVector(k.r, -2.2)
        .addScaledVector(k.up, -0.45)
      a.copy(k.focus).addScaledVector(k.up, 0.15)
    },
  },
  {
    name: 'wheel',
    fov: 72,
    smooth: 30,
    place: (k, u, p, a) => {
      p.copy(k.focus).addScaledVector(k.f, 2.3).addScaledVector(k.r, -1.5).addScaledVector(k.up, -0.65)
      a.copy(k.focus)
        .addScaledVector(k.f, -4 - u)
        .addScaledVector(k.r, -0.7)
        .addScaledVector(k.up, -0.45)
    },
  },
  {
    name: 'orbit',
    fov: 44,
    place: (k, u, p, a) => {
      const t = 0.5 + u * 1.6 // round the rover, from its front-left
      p.copy(k.focus)
        .addScaledVector(k.f, Math.cos(t) * 9.5)
        .addScaledVector(k.r, -Math.sin(t) * 9.5)
        .addScaledVector(k.up, 1.4 + 0.6 * u)
      a.copy(k.focus)
    },
  },
  {
    name: 'crane',
    fov: 50,
    place: (k, u, p, a) => {
      const e = u * u * (3 - 2 * u)
      p.copy(k.focus)
        .addScaledVector(k.f, -(5 + 5 * e))
        .addScaledVector(k.r, 1.5)
        .addScaledVector(k.up, 0.6 + 16 * e)
      a.copy(k.focus).addScaledVector(k.f, 2 + 4 * e)
    },
  },
  {
    name: 'fly-by',
    fov: 30,
    smooth: 60,
    start: (k, anchor) => {
      anchor
        .copy(k.focus)
        .addScaledVector(k.f, 6 + Math.abs(k.speed) * 3.2)
        .addScaledVector(k.r, 3.5)
      groundPoint(anchor, tmp)
      anchor.copy(tmp).addScaledVector(k.up, 0.8)
    },
    place: (k, _u, p, a, anchor) => {
      p.copy(anchor)
      a.copy(k.focus)
    },
  },
  {
    name: 'telephoto',
    fov: 13,
    place: (k, u, p, a) => {
      p.copy(k.focus)
        .addScaledVector(k.f, -32 + 4 * u)
        .addScaledVector(k.r, 16)
        .addScaledVector(k.up, 3.5)
      a.copy(k.focus)
    },
  },
  {
    name: 'earth',
    fov: 36,
    place: (k, u, p, a) => {
      // Behind the rover as seen from Earth's direction, low: the rover against Earth in the sky.
      p.copy(k.focus)
        .addScaledVector(k.earthFlat, -(8.5 - 1.5 * u))
        .addScaledVector(tmp.crossVectors(k.earthFlat, k.up), 1.4)
        .addScaledVector(k.up, -0.55)
      a.copy(k.focus).addScaledVector(k.earth, 10)
    },
  },
  {
    name: 'drone',
    fov: 48,
    place: (k, u, p, a) => {
      p.copy(k.focus)
        .addScaledVector(k.up, 20 - 4 * u)
        .addScaledVector(k.f, -2.5)
        .addScaledVector(k.r, 1)
      a.copy(k.focus).addScaledVector(k.f, 2.5)
    },
  },
]

const SHOT_SECONDS = 7

/** Runs the director: moves `camera` for this frame. Returns the point it looks at. */
export class Director {
  private i = -1
  private t = 0
  private cut = true
  private order: number[] = []
  private anchor = new THREE.Vector3()
  private pos = new THREE.Vector3()
  private aim = new THREE.Vector3()
  private k: Frame = {
    f: new THREE.Vector3(),
    r: new THREE.Vector3(),
    up: new THREE.Vector3(),
    focus: new THREE.Vector3(),
    speed: 0,
    earth: new THREE.Vector3(),
    earthFlat: new THREE.Vector3(),
  }
  readonly look = new THREE.Vector3()

  /** Start over with a fresh cut (each time the mode is switched on), with shot `name` first if given. */
  reset(name?: string | null) {
    this.t = SHOT_SECONDS
    const j = name ? SHOTS.findIndex((s) => s.name === name) : -1
    if (j >= 0) this.order = [j, ...this.order.filter((x) => x !== j)]
  }

  update(camera: THREE.PerspectiveCamera, pose: RoverPose, focus: THREE.Vector3, dt: number) {
    const k = this.k
    k.up.copy(pose.frame.up)
    k.f.copy(pose.forward)
    k.r.crossVectors(k.f, k.up)
    k.focus.copy(focus)
    k.earth.copy(skyFrame.earth)
    k.earthFlat.copy(k.earth).addScaledVector(k.up, -k.earth.dot(k.up)).normalize()
    k.speed = pose.speed
    this.t += dt
    if (this.t >= SHOT_SECONDS) {
      // The next shot: through a shuffled order, never repeating the last.
      if (!this.order.length) {
        this.order = SHOTS.map((_, j) => j).sort(() => Math.random() - 0.5)
        if (this.order[0] === this.i) this.order.push(this.order.shift()!)
      }
      this.i = this.order.shift()!
      this.t = 0
      this.cut = true
      SHOTS[this.i].start?.(k, this.anchor)
    }
    const shot = SHOTS[this.i]
    shot.place(k, this.t / SHOT_SECONDS, this.pos, this.aim, this.anchor)
    // Never under the ground (nor inside the lander: CameraRig keeps the driving camera out of it too).
    keepAbove(this.pos, 0.3)
    if (this.cut) {
      camera.position.copy(this.pos)
      this.look.copy(this.aim)
      camera.fov = shot.fov
      this.cut = false
    } else {
      const s = 1 - Math.exp(-dt * (shot.smooth ?? 5))
      camera.position.lerp(this.pos, s)
      this.look.lerp(this.aim, Math.min(1, s * 2))
      camera.fov += (shot.fov - camera.fov) * s
    }
    camera.updateProjectionMatrix()
    camera.up.copy(k.up)
    camera.lookAt(this.look)
  }
}
