import * as THREE from 'three'
import { STATIONS } from '../../content/stations'
import { STATION_FRAME, STATION_POS, stationLocal } from '../../experience/stations/stationPlace'
import { CENTRE, groundPoint } from '../../experience/world/planet'
import { SHIP_KEEP_OUT } from '../../experience/world/shipPlace'

/**
 * Where the worker rovers (fleet.ts) work at each station, and what they keep out of: every station's pad and
 * the ring the player parks in, its mission site, its landmark, the starship, the rocket.
 *
 * Each station has a yard: work spots on a ring 13–30 m out, each with what to face there — the station, its
 * site or landmark (an inspection) or the open ground beyond (a survey) — and, where its lanes leave
 * (network.ts), a gate on the ring toward the next station.
 */
export const VISIT_RING = 17 // m: the gates, where the lanes start
const RING_IN = 13,
  RING_OUT = 30
const SPOTS = 16 // a station

export interface Spot {
  p: THREE.Vector3
  look: THREE.Vector3
  survey: boolean
  taken: number // the worker there, or -1
}
export interface KeepCircle {
  p: THREE.Vector3
  r: number
  /** the starship's: the rovers keep out of it, but it isn't a thing to inspect */
  big?: boolean
}

/** Every circle the workers keep out of (world points on the ground). */
export const KEEP: KeepCircle[] = []
/** Each station's work spots. */
export const YARDS: Spot[][] = []
let ready = false
export const layoutReady = () => ready

/** A small seeded random (mulberry32): the yards come out the same every visit. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ground distance (m) from p to the nearest keep-out circle's edge (negative inside). */
export function clearance(p: THREE.Vector3) {
  let best = Infinity
  for (const k of KEEP) best = Math.min(best, p.distanceTo(k.p) - k.r)
  return best
}

/**
 * Lays the yards out. `site(i)`: station i's mission site (east, south m from it), if it has one; `extra`:
 * anything else to keep out of (the rocket).
 */
export function initLayout(site: (i: number) => [number, number] | undefined, extra: KeepCircle[] = []) {
  KEEP.length = 0
  YARDS.length = 0
  for (let i = 0; i < STATIONS.length; i++) {
    KEEP.push({ p: STATION_POS[i].clone(), r: 9 }) // (the pad and the ring the player parks in)
    const o = site(i)
    if (o) KEEP.push({ p: groundPoint(stationLocal(i, o[0], 0, o[1])), r: 7.5 })
    const lm = STATIONS[i].landmark
    if (lm) KEEP.push({ p: groundPoint(stationLocal(i, lm.offset[0], 0, lm.offset[1])), r: Math.max(6, lm.height) })
    for (const b of STATIONS[i].real ?? []) KEEP.push({ p: groundPoint(stationLocal(i, b.offset[0], 0, b.offset[1])), r: b.model === 'lunar-rover' ? 5 : 7.5 })
  }
  for (const k of SHIP_KEEP_OUT) KEEP.push({ p: k.c.clone(), r: k.r, big: true })
  KEEP.push(...extra)
  for (let i = 0; i < STATIONS.length; i++) {
    const r = rng(1000 + i * 77)
    const spots: Spot[] = []
    const things = KEEP.filter((k) => !k.big && k.p.distanceTo(STATION_POS[i]) < 40)
    for (let k = 0, tries = 0; spots.length < SPOTS && tries < 400; tries++, k++) {
      const a = (k / SPOTS) * Math.PI * 2 + (r() - 0.5) * 0.5
      const d = RING_IN + r() * (RING_OUT - RING_IN)
      const p = groundPoint(stationLocal(i, Math.cos(a) * d, 0, Math.sin(a) * d))
      if (clearance(p) < 3 || spots.some((s) => s.p.distanceTo(p) < 5)) continue
      // what to face: the nearest of the station's things, mostly; now and then the open ground beyond
      const survey = r() < 0.3
      let look: THREE.Vector3
      if (survey) look = groundPoint(stationLocal(i, Math.cos(a) * (d + 14), 0, Math.sin(a) * (d + 14)))
      else {
        let near = things[0]
        for (const t of things) if (t.p.distanceTo(p) - t.r < near.p.distanceTo(p) - near.r) near = t
        look = near.p.clone()
      }
      spots.push({ p, look, survey, taken: -1 })
    }
    YARDS.push(spots)
  }
  ready = true
}

/** A point on station i's ring, VISIT_RING m out, toward world point `to` — turned round anything in the way. */
export function gateToward(i: number, to: THREE.Vector3, out = new THREE.Vector3()) {
  const f = STATION_FRAME[i]
  const d = to.clone().sub(STATION_POS[i])
  const a0 = Math.atan2(d.dot(f.south), d.dot(f.east))
  for (let k = 0; k < 24; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.13
    stationLocal(i, Math.cos(a) * VISIT_RING, 0, Math.sin(a) * VISIT_RING, out)
    groundPoint(out, out)
    if (clearance(out) > 4.5) return out
  }
  return out
}

/** The unit direction from the moon's centre. */
export const dirOf = (p: THREE.Vector3) => p.clone().sub(CENTRE).normalize()
