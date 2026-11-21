import * as THREE from 'three'
import type { AstroPose } from './astroModel'
import type { JointName } from './astroRig'

/**
 * The astronaut's actions, as joint rotations about its standing pose (astroModel.ts), in the figure's
 * axes: x its left, y up, z forward. (About x: positive tips a downward limb back, a raised one forward;
 * about z: positive swings a limb toward the figure's left.)
 *
 *  - idle: breathing in the suit, the helmet turning now and then, arms a little out (the suit's pressure);
 *  - walk / run: the Apollo crews' lunar lope — a bound per step, knees soft, arms swinging out for balance,
 *    a forward lean (more when running); `t` is the stride phase (radians);
 *  - wave: the right arm up, the forearm swinging;
 *  - open: arms opened wide (presenting);
 *  - point: the right arm out ahead;
 *  - sit: seated at the rover's controls — thighs forward, knees bent, hands on the hand controller.
 * `blend` mixes poses; `k` (0…1) scales one in.
 */
export type Action = 'idle' | 'walk' | 'run' | 'wave' | 'open' | 'point' | 'sit'

const E = (x = 0, y = 0, z = 0) => new THREE.Euler(x, y, z)

export function astroPose(a: Action, t: number, k = 1): AstroPose {
  const s = Math.sin(t)
  switch (a) {
    case 'idle': {
      const b = Math.sin(t * 0.9) // (breathing)
      return {
        chest: E(0.02 * b * k, 0.05 * Math.sin(t * 0.21) * k, 0),
        neck: E(0.04 * Math.sin(t * 0.33) * k, 0.35 * Math.sin(t * 0.17) * k, 0),
        shoulderR: E(0.04 * b * k, 0, -0.06 * k),
        shoulderL: E(0.04 * b * k, 0, 0.06 * k),
        elbowR: E(-0.15 * k, 0, 0),
        elbowL: E(-0.15 * k, 0, 0),
      }
    }
    case 'walk':
    case 'run': {
      const run = a === 'run' ? 1 : 0
      const sw = (0.42 + 0.22 * run) * k
      const knee = (0.55 + 0.35 * run) * k
      return {
        pelvis: E(0, 0.08 * s * k, 0),
        chest: E((0.12 + 0.12 * run) * k, -0.12 * s * k, 0),
        neck: E(-(0.08 + 0.1 * run) * k, 0.06 * s * k, 0),
        hipR: E(-s * sw - 0.05 * k, 0, 0),
        hipL: E(s * sw - 0.05 * k, 0, 0),
        kneeR: E(Math.max(0, s) * knee + 0.12 * k, 0, 0),
        kneeL: E(Math.max(0, -s) * knee + 0.12 * k, 0, 0),
        ankleR: E(-Math.max(0, s) * 0.25 * k, 0, 0),
        ankleL: E(-Math.max(0, -s) * 0.25 * k, 0, 0),
        shoulderR: E(s * sw * 0.65, 0, -(0.22 + 0.2 * run) * k),
        shoulderL: E(-s * sw * 0.65, 0, (0.22 + 0.2 * run) * k),
        elbowR: E(-(0.45 + 0.3 * run) * k, 0, 0),
        elbowL: E(-(0.45 + 0.3 * run) * k, 0, 0),
      }
    }
    case 'wave':
      return {
        shoulderR: E(-0.35 * k, 0, -2.35 * k),
        elbowR: E(-0.2 * k, 0, (-0.55 + 0.45 * Math.sin(t * 7)) * k),
        neck: E(0, 0.15 * k, 0),
        shoulderL: E(0, 0, 0.1 * k),
      }
    case 'open':
      return {
        shoulderR: E(-0.25 * k, 0, -1.05 * k),
        shoulderL: E(-0.25 * k, 0, 1.05 * k),
        elbowR: E(-0.25 * k, 0, 0),
        elbowL: E(-0.25 * k, 0, 0),
        chest: E(-0.04 * k, 0, 0),
      }
    case 'point':
      return {
        shoulderR: E(-1.45 * k, 0.1 * k, -0.08 * k),
        elbowR: E(-0.05 * k, 0, 0),
        neck: E(0.05 * k, -0.2 * k, 0),
        chest: E(0, -0.12 * k, 0),
      }
    case 'sit':
      return {
        hipR: E(-1.5 * k, 0, -0.06 * k),
        hipL: E(-1.5 * k, 0, 0.06 * k),
        kneeR: E(1.45 * k, 0, 0),
        kneeL: E(1.45 * k, 0, 0),
        ankleR: E(-0.1 * k, 0, 0),
        ankleL: E(-0.1 * k, 0, 0),
        chest: E(-0.08 * k, 0, 0),
        shoulderR: E(-0.75 * k, 0, -0.1 * k),
        shoulderL: E(-0.75 * k, 0, 0.1 * k),
        elbowR: E(-0.9 * k, 0, 0),
        elbowL: E(-0.9 * k, 0, 0),
      }
  }
}

/** Sum of poses (each already scaled by its own weight): rotations added per axis (small-angle blend). */
export function blend(...poses: AstroPose[]): AstroPose {
  const out: AstroPose = {}
  for (const p of poses)
    for (const j of Object.keys(p) as JointName[]) {
      const e = p[j]!
      const o = (out[j] ??= new THREE.Euler())
      o.set(o.x + e.x, o.y + e.y, o.z + e.z)
    }
  return out
}
