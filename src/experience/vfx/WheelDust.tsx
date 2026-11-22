import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DustSystem } from './dust'
import { DustPlume } from './dustPlume'
import { DustCloud } from './dustCloud'
import { wheelContacts } from '../rover/telemetry'
import { PRESETS, useSettings } from '../../stores/settings'
import { dirOf } from '../world/planet'
import { skyFrame } from '../world/skyFrame'

// A light, standard kick-up (the user asked for less): a thin fan off each wheel, more when slipping.
const RATE = 8 // grains per second per wheel, per m/s of speed (at the high preset)
const PLUME_RATE = 5.5 // rooster-tail sprites per second per wheel, per m/s
// No billowing clouds: there's no air to hold dust up (owner, 2026-11-22: only the mothership has gas).
const CLOUD_RATE = 0
const deg = THREE.MathUtils.degToRad

/**
 * The dust each wheel throws, from what it's doing to the ground (rover/telemetry.ts):
 *  - Rolling: the tread lifts regolith and releases it backwards and up, 20–65° — arcs that rise higher
 *    the faster the rover goes.
 *  - Driving hard (accelerating, climbing): more grains, thrown lower and further back as the wheel digs.
 *  - Braking: the soil is shoved forward, ahead of the wheel.
 *  - Turning: the wheels push soil out of the turn, a sideways spray.
 * How hard is measured by the share of the wheel's grip in use, so a slipping wheel throws the most.
 * Two layers, both true to a vacuum — every particle flies a clean parabola and drops back, nothing hangs or
 * billows: the rooster-tail sheet of fine dust off the treads (dustPlume.ts, soft streaks) and coarse
 * grains and clods (dust.ts, specks). (The billowing cloud layer, dustCloud.ts, is off: CLOUD_RATE 0.)
 */
export function WheelDust() {
  const quality = useSettings((s) => s.quality)
  const capacity = PRESETS[quality].dust
  const dust = useMemo(() => new DustSystem(capacity), [capacity])
  const plume = useMemo(() => new DustPlume(Math.round(capacity * 0.4)), [capacity])
  const cloud = useMemo(() => new DustCloud(Math.max(160, Math.round(capacity * 0.16))), [capacity])
  useEffect(
    () => () => {
      dust.dispose()
      plume.dispose()
      cloud.dispose()
    },
    [dust, plume, cloud],
  )
  const owedCloud = useRef(new Float32Array(6))
  const owed = useRef(new Float32Array(6))
  const owedPlume = useRef(new Float32Array(6))
  const v = useMemo(() => ({ p: new THREE.Vector3(), vel: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }), [])

  useFrame(({ clock, camera, size }, dt) => {
    const time = clock.elapsedTime
    const rateScale = capacity / PRESETS.high.dust
    // Gravity and light where the rover is: the local vertical, and the Sun as it stands over it.
    const on = wheelContacts.find((w) => w.contact)
    if (on) dirOf(on.point, v.up)
    for (const u of [dust.uniforms, plume.uniforms, cloud.uniforms]) {
      u.uUp.value.copy(v.up)
      u.uSun.value.copy(skyFrame.sun)
    }
    for (let i = 0; i < wheelContacts.length; i++) {
      const w = wheelContacts[i]
      const speed = Math.abs(w.speed)
      if (!w.contact || (speed < 0.15 && w.grip < 0.5)) {
        owed.current[i] = owedPlume.current[i] = owedCloud.current[i] = 0
        continue
      }
      const grip = Math.max(1, 0.9 * w.load)
      const driveU = Math.min(1.5, Math.abs(w.drive) / grip) // share of grip used along the wheel
      const sideU = Math.min(1.5, Math.abs(w.side) / grip) // and across it
      const slip = Math.max(0, w.grip - 0.5)
      const amount = (speed + 0.6 * slip) * (1 + 1.5 * slip) * Math.min(dt, 0.05) * rateScale
      owed.current[i] += RATE * amount
      owedPlume.current[i] += PLUME_RATE * amount
      const travel = Math.sign(w.speed) || 1
      // The clouds: puffs thrown back out of the tread (forward when braking, out of the turn when
      // cornering), carried a little with the wheel, rising slowly as they bloom.
      // (not standing still: a parked rover's brake holding it on a slope reads as slip, not dust)
      if (speed > 0.5) owedCloud.current[i] += CLOUD_RATE * amount
      while (owedCloud.current[i] >= 1) {
        owedCloud.current[i] -= 1
        const r = Math.random
        const dU = Math.min(1.5, Math.abs(w.drive) / grip),
          sU = Math.min(1.5, Math.abs(w.side) / grip)
        v.vel
          .copy(v.up)
          .multiplyScalar((0.35 + 0.7 * r()) * (0.35 + 0.1 * speed))
          .addScaledVector(w.forward, w.speed * 0.32 - travel * (0.4 + 0.8 * r()))
          .addScaledVector(w.forward, -Math.sign(w.drive) * dU * 0.9)
          .addScaledVector(w.right, (r() - 0.5) * 1.3 - Math.sign(w.side) * sU * 1.6)
        v.p
          .copy(w.point)
          .addScaledVector(w.forward, -travel * (0.2 + 0.3 * r()))
          .addScaledVector(w.right, (r() - 0.5) * 0.3)
          .addScaledVector(v.up, 0.18)
        cloud.emit(time, v.p, v.vel, 0.18, 0.38 + 0.34 * r() + 0.03 * speed, 2 + 1.6 * r() + 0.1 * speed, Math.min(1, 0.35 + 0.07 * speed + 0.6 * slip))
      }
      while (owed.current[i] >= 1 || owedPlume.current[i] >= 1) {
        const sheet = owedPlume.current[i] >= 1
        if (sheet) owedPlume.current[i] -= 1
        else owed.current[i] -= 1
        const r = Math.random
        const dig = Math.max(0, Math.sign(w.drive) === travel ? driveU - 0.4 : 0) // accelerating or climbing
        // Low arcs, under ~1.5 m: thrown higher (as lunar gravity would let them), the grains and streaks
        // showed against the black sky as smudges with the camera low behind the rover.
        const a = deg(14 + 26 * r()) - deg(10) * dig
        const s = (Math.min(speed, 6) * (0.2 + 0.45 * r()) + 0.2) * 0.6
        v.vel
          .copy(v.up)
          .multiplyScalar(s * Math.sin(a))
          .addScaledVector(w.forward, -travel * s * Math.cos(a) * 0.55) // off the back of the tread
          .addScaledVector(w.forward, w.speed * (0.2 + 0.4 * r())) // carried along with the wheel
          .addScaledVector(w.right, (r() - 0.5) * 0.6 * s)
          // Soil goes opposite to the force the ground puts on the rover: back when driving, ahead
          // when braking, out of the turn when cornering.
          .addScaledVector(w.forward, -Math.sign(w.drive) * driveU * s * 0.8)
          .addScaledVector(w.right, -Math.sign(w.side) * sideU * s * 0.9)
        v.p
          .copy(w.point)
          .addScaledVector(w.forward, -travel * (0.05 + 0.15 * r()))
          .addScaledVector(w.right, (r() - 0.5) * 0.16)
        v.p.addScaledVector(v.up, 0.03)
        if (sheet) {
          // The fine-dust sheet: thrown off the top of the tread, rising in a fan behind the wheel.
          const lift = 0.15 + 0.13 * r()
          v.p.addScaledVector(v.up, lift)
          plume.emit(time, v.p, v.vel, 0.04 + lift, 0.07 + 0.12 * r())
        }
        // Each speck stands for a clod of grains: 1–4 cm.
        else dust.emit(time, v.p, v.vel, 0.04, 0.01 + 0.03 * r() ** 2)
      }
    }
    dust.update(time, camera as THREE.PerspectiveCamera, size.height)
    plume.update(time, size.width / Math.max(1, size.height))
    cloud.update(time)
  })

  return (
    <>
      <primitive object={plume.mesh} />
      <primitive object={dust.points} />
    </>
  )
}
