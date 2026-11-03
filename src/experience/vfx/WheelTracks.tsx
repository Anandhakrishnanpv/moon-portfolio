import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { TrackMap, type Stamp } from './tracks'
import { wheelContacts } from '../rover/telemetry'
import type { RoverPose } from '../rover/RoverVehicle'

const TYRE_WIDTH = 0.22 // m (the model's tyres)

/**
 * Presses each wheel into the track map (tracks.ts) as it rolls: a stamp from where the wheel touched
 * last frame to where it touches now, so the track is continuous at any frame rate. A wheel pressing
 * harder (slipping, digging, sliding) sinks deeper; a wheel in the air leaves nothing.
 */
export function WheelTracks({ pose }: { pose: React.RefObject<RoverPose> }) {
  const gl = useThree((s) => s.gl)
  const map = useMemo(() => new TrackMap(wheelContacts.length), [])
  useEffect(() => () => map.dispose(), [map])
  const last = useRef<(THREE.Vector2 | null)[]>(wheelContacts.map(() => null))
  const stamps = useMemo<Stamp[]>(() => [], [])
  const c = useMemo(() => new THREE.Vector2(), [])

  useFrame(() => {
    const p = pose.current
    if (!p.ready) return
    map.follow(gl, p.position)
    stamps.length = 0
    for (let i = 0; i < wheelContacts.length; i++) {
      const w = wheelContacts[i]
      const prev = last.current[i]
      if (!w.contact) {
        last.current[i] = null
        continue
      }
      // (In the map's own coordinates: along the ground at the map's centre.)
      map.coords(w.point, c)
      if (!prev) {
        last.current[i] = c.clone()
        continue
      }
      const dx = c.x - prev.x,
        dz = c.y - prev.y
      const d = Math.hypot(dx, dz)
      if (d < 0.02) continue // (stopped: nothing new to press)
      if (d > 1.5) {
        prev.copy(c) // a jump (a bounce, a reset): start a new track
        continue
      }
      stamps.push({
        x: (c.x + prev.x) / 2,
        z: (c.y + prev.y) / 2,
        dirX: dx / d,
        dirZ: dz / d,
        length: d + 0.06,
        width: TYRE_WIDTH,
        depth: Math.min(1.5, 1 + Math.max(0, w.grip - 0.5)),
      })
      prev.copy(c)
    }
    map.stamp(gl, stamps)
  })
  return null
}
