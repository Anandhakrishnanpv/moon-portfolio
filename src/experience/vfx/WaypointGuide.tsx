import { cinema } from '../world/cinema'
import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { currentTarget, useCustomWaypoint, WAYPOINT_REACHED } from '../../systems/route/target'
import { useReveal } from '../../stores/reveal'
import { useOnFoot } from '../../systems/player/onFoot'
import { guide, marker, updateGuide } from '../../systems/route/guide'
import { STEP } from '../../systems/route/route'
import { CENTRE } from '../world/planet'
import { useCinematic } from '../camera/cinematic'
import type { RoverPose } from '../rover/RoverVehicle'
import { createWindGuide } from './windGuide'

const SAMPLES = 64 // route points looked at for the speed advice: ~95 m ahead
const A_LAT = 3.2 // m/s²: the sideways grip the advice assumes (comfortable, below the limit)
const A_BRAKE = 2.6 // m/s²: the braking it assumes
const V_MAX = 10 // m/s: turbo's top speed
const V_ARRIVE = 3 // m/s at the station

const BLUE = new THREE.Color('#3fa9ff'),
  YELLOW = new THREE.Color('#ffc53d'),
  RED = new THREE.Color('#ff3b30')

/**
 * The way to the next waypoint, drawn on the ground as a racing game's driving line: a ribbon of
 * chevrons scrolling along the planned route (systems/route/guide.ts — round massifs and steep crater
 * walls, not straight over them), ~95 m ahead of the player. Its colour is the advice for the rover's
 * speed: blue where it can keep going, yellow to ease off, red to brake — worked out from how sharp the
 * bends ahead are and how fast it's going (on foot it stays blue). It fades in at the player's feet and
 * out ahead, and ends at the station. Hidden before the game starts, in the cinematic camera and at the
 * station itself.
 */
export function WaypointGuide({ player, rover }: { player: React.RefObject<RoverPose>; rover: React.RefObject<RoverPose> }) {
  // The guiding wind (vfx/windGuide.ts): the way shown as a stream of moon dust riding toward it.
  const wind = useMemo(createWindGuide, [])
  useEffect(() => () => wind.dispose(), [wind])
  const mesh = wind.mesh
  const v = useMemo(
    () => ({
      t: new THREE.Vector3(),
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      q: new THREE.Vector3(),
      c: new THREE.Color(),
      vAllow: new Float32Array(SAMPLES),
      kap: new Float32Array(SAMPLES),
    }),
    [],
  )

  useFrame(({ clock, camera }, dt) => {
    const p = player.current
    const t = currentTarget()
    // The map waypoint, reached: cleared (the guide goes back to the stations).
    if (t && t.kind === 'waypoint' && p.ready && p.position.distanceTo(t.pos) < WAYPOINT_REACHED) {
      useCustomWaypoint.getState().set(null)
      return
    }
    if (p.ready) updateGuide(p.position, t, Math.min(dt, 0.1))
    // The destination marker's place on screen (components/WaypointMarker.tsx): above the target.
    // (not in the hidden cave: the line would run through its rock in the dark, and there's nowhere to go but out)
    const on = p.ready && !!t && useReveal.getState().stage === 'done' && !useCinematic.getState().on && cinema.cave < 0.05
    marker.visible = on && p.position.distanceTo(t!.pos) > 12
    if (marker.visible && t) {
      v.q.copy(t.pos).sub(CENTRE).normalize()
      v.t.copy(t.pos).addScaledVector(v.q, t.kind === 'station' ? 6.5 : t.kind === 'gate' ? 8.5 : 2.5)
      v.up.copy(v.t).applyMatrix4(camera.matrixWorldInverse)
      marker.behind = v.up.z > 0
      v.t.project(camera)
      marker.x = marker.behind ? -v.t.x : v.t.x
      marker.y = marker.behind ? -v.t.y : v.t.y
      marker.key = t.key
      marker.title = t.title
      marker.kind = t.kind
      marker.pos.copy(t.pos)
    }
    const r = guide.route
    const show =
      p.ready &&
      r &&
      t &&
      guide.goal === t.key &&
      useReveal.getState().stage === 'done' &&
      !useCinematic.getState().on &&
      cinema.cave < 0.05 &&
      p.position.distanceTo(t.pos) > 7
    if (!show) {
      mesh.visible = false
      return
    }
    mesh.visible = true
    const i0 = guide.at
    const count = Math.min(SAMPLES, r.points.length - i0)
    if (count < 2) {
      mesh.visible = false
      return
    }
    const s0 = r.cum[i0] // (distances from the player's spot on the route)

    // Speed advice: how sharp each bend is, the speed it allows, and, working back from the far end,
    // the speed it's still possible to brake down to each one from.
    for (let k = 0; k < count; k++) {
      const a = r.dirs[Math.max(0, i0 + k - 2)],
        b = r.dirs[i0 + k],
        c = r.dirs[Math.min(r.dirs.length - 1, i0 + k + 2)]
      const t1 = v.t.copy(b).sub(a),
        t2 = v.q.copy(c).sub(b)
      const l1 = t1.length(),
        l2 = t2.length()
      v.kap[k] = l1 > 1e-9 && l2 > 1e-9 ? t1.angleTo(t2) / (2 * STEP) : 0
    }
    const reachesEnd = i0 + count >= r.points.length
    for (let k = count - 1; k >= 0; k--) {
      // (smooth the curvature a little: the route's corners are rounded, but its samples are close)
      const kap = Math.max(v.kap[k], k > 0 ? v.kap[k - 1] * 0.8 : 0, k < count - 1 ? v.kap[k + 1] * 0.8 : 0)
      let allow = Math.min(V_MAX, kap > 1e-4 ? Math.sqrt(A_LAT / kap) : V_MAX)
      const after = k === count - 1 ? (reachesEnd ? V_ARRIVE : V_MAX) : v.vAllow[k + 1]
      allow = Math.min(allow, Math.sqrt(after * after + 2 * A_BRAKE * STEP))
      v.vAllow[k] = allow
    }
    const onFoot = useOnFoot.getState().onFoot
    const speed = onFoot ? 0 : Math.max(0, rover.current.speed)

    // The wind, tinted by the advice where each wisp is: blue → yellow → red as the speed over it grows.
    const colorAt = (d: number, out: THREE.Color) => {
      const k = Math.min(count - 1, Math.max(0, Math.round(d / STEP)))
      const over = speed - v.vAllow[k]
      if (over < 0.4) out.copy(BLUE)
      else if (over < 2) out.copy(BLUE).lerp(YELLOW, Math.min(1, (over - 0.4) / 0.9))
      else out.copy(YELLOW).lerp(RED, Math.min(1, (over - 2) / 1.2))
    }
    // (to the destination when it's in reach, else ~60 m ahead)
    const L = Math.min(60, r.cum[i0 + count - 1] - s0)
    wind.update(r, i0, L, clock.elapsedTime, Math.min(dt, 0.1), colorAt)
  })
  return <primitive object={mesh} />
}
