import * as THREE from 'three'
import { create } from 'zustand'
import { STATIONS } from '../../content/stations'
import { STATION_FRAME, STATION_POS, stationLocal } from './stationPlace'
import { frameAt, groundPoint } from '../world/planet'

/**
 * Where a station's hologram stands while its panel is open, and what it shares with the screen.
 *
 * The hologram is a real object in the world (StationHologram.tsx): a projector pad on the ground beside
 * the station, on the rover's side, with the panel projected over it. It is placed when the panel opens,
 * facing back towards where the rover came from, a few metres to the side of the station so the station
 * and the rover stand to its left in the shot (as in a showcase), clear of the lander and the guide's own
 * pad, with the rover out of the camera's way, and turned so the lander isn't standing right behind the
 * panel. The camera (camera/CameraRig.tsx) frames it from the front.
 *
 * Frame: `right`, `up`, `fwd` (towards the viewer), metres; `pos` is the pad's centre on the ground.
 */
export const holoAnchor = {
  idx: -1,
  pos: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  fwd: new THREE.Vector3(0, 0, 1),
  right: new THREE.Vector3(1, 0, 0),
}

const SIDE = 4.2 // m from the station's centre, sideways
const OUT = 0.8 // m towards the viewer

const VIEW_DIST = 4.6 // m: roughly where the camera will stand in front of it (camera/CameraRig.tsx)

const v = {
  h: new THREE.Vector3(),
  s: new THREE.Vector3(),
  away: new THREE.Vector3(),
  side: new THREE.Vector3(),
  p: new THREE.Vector3(),
  q: new THREE.Vector3(),
  d: new THREE.Vector3(),
  c: new THREE.Vector3(),
  e: new THREE.Vector3(),
  f: new THREE.Vector3(),
  g: new THREE.Vector3(),
}

/** Places the hologram of station `idx` for a rover at `rover` (world), once per opening. */
export function ensureHologram(idx: number, rover: THREE.Vector3) {
  if (holoAnchor.idx === idx) return holoAnchor
  const st = STATION_POS[idx],
    f = STATION_FRAME[idx]
  const away = v.away.copy(rover).sub(st)
  away.addScaledVector(f.up, -away.dot(f.up))
  if (away.lengthSq() < 0.25) away.copy(f.south)
  away.normalize()
  // Candidates: either side of the station, facing the rover's way or turned up to ±50° from it. Each
  // must keep clear of the lander and the guide's pad; then the best is the one that keeps the lander out
  // from behind the panel in the shot (and, all else equal, faces the rover's way, on the right).
  const obstacles: { c: THREE.Vector3; r: number }[] = [{ c: stationLocal(idx, 1.4, 0, 0.6), r: 1.0 }]
  const lm = STATIONS[idx].landmark
  const lander = lm ? stationLocal(idx, lm.offset[0], lm.height * 0.45, lm.offset[1]) : null
  if (lm) obstacles.push({ c: stationLocal(idx, lm.offset[0], 0, lm.offset[1]), r: lm.height * 0.7 })
  let best = -Infinity
  for (const turn of [0, 0.45, -0.45, 0.9, -0.9]) {
    const dir = v.d.copy(away).applyAxisAngle(f.up, turn)
    const side = v.side.crossVectors(f.up, dir) // the viewer's right
    for (const s of [1, -1]) {
      v.p
        .copy(st)
        .addScaledVector(side, s * SIDE)
        .addScaledVector(dir, OUT)
      const room = Math.min(...obstacles.map((o) => v.p.distanceTo(o.c) - o.r - 1.6))
      let score = (room >= 0.5 ? 0 : -100 + room) - Math.abs(turn) * 2 - (s < 0 ? 0.5 : 0)
      const cam = v.c.copy(v.p).addScaledVector(dir, VIEW_DIST).addScaledVector(f.up, 1.75)
      // The rover must stand clear of the pad and out of the camera's line of sight to the panel.
      v.h.copy(v.p).addScaledVector(f.up, 1.2)
      const blocked = segmentDistance(rover, cam, v.h) - 2.4
      if (blocked < 0) score -= 40 - blocked * 10
      if (rover.distanceTo(v.p) < 3) score -= 40
      if (lander) {
        // How far off the line of sight (camera to panel) the lander stands, seen from the camera.
        const look = v.e.copy(v.p).sub(cam).normalize()
        const toL = v.g.copy(lander).sub(cam).normalize()
        score += Math.min(1.2, Math.acos(Math.max(-1, Math.min(1, look.dot(toL))))) * 8
      }
      if (score > best) {
        best = score
        v.q.copy(v.p)
        v.f.copy(dir)
      }
    }
  }
  away.copy(v.f)
  groundPoint(v.q, holoAnchor.pos)
  const fr = frameAt(holoAnchor.pos)
  holoAnchor.up.copy(fr.up)
  holoAnchor.fwd.copy(away).addScaledVector(fr.up, -away.dot(fr.up)).normalize()
  holoAnchor.right.crossVectors(holoAnchor.up, holoAnchor.fwd).normalize()
  holoAnchor.idx = idx
  return holoAnchor
}

/** Distance from point p to the segment a–b. */
function segmentDistance(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  const ab = v.s.copy(b).sub(a)
  const t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq())))
  return p.distanceTo(ab.multiplyScalar(t).add(a))
}

/** Forgets the placement (the hologram has gone): the next opening places it afresh. */
export function clearHologram() {
  holoAnchor.idx = -1
}

/**
 * The hologram's own light on the scene (cyan, at the panel's heart). It exists from the start, dark,
 * and is added to the scene with the rest of the lighting (world/Lighting.tsx), not with the hologram:
 * the hologram mounts later (it waits for a texture), and a light appearing after the shaders were
 * warmed up changed every lit material's program — terrain, rocks and the rest all compiled twice, the
 * second time mid-opening. StationHologram drives its position and intensity.
 */
export const holoLight = new THREE.PointLight(new THREE.Color(0.32, 0.8, 1.0), 0, 16, 2)

/**
 * The projector's state, shared by the 3D hologram and the panel on screen (StationUI.tsx), written by
 * StationHologram every frame: `power` 0…1 (powering up, or down), `flicker` the emitter's output now
 * (~0.85…1, a slow wander with brief dips), `glitch` > 0 during a signal drop-out.
 */
export const holoSignal = { power: 0, flicker: 1, glitch: 0 }

/**
 * Where the panel's DOM goes: elements inside the 3D hologram (drei's Html, placed in the world), filled
 * by the panel (components/StationUI.tsx) through portals. Null until the hologram has mounted them.
 */
interface Slots {
  main: HTMLElement | null
  cta: HTMLElement | null
  set: (k: 'main' | 'cta', el: HTMLElement | null) => void
}
export const useHoloSlots = create<Slots>((set) => ({
  main: null,
  cta: null,
  set: (k, el) => set((s) => (s[k] === el ? s : { ...s, [k]: el })),
}))
