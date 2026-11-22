import type RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { timed } from '../../utils/perfMarks'
import { caveSlotWanted, heightAtDir, PLANET_R } from '../terrain/heightfield'
import { scatter } from '../terrain/rockScatter'
import { CENTRE, frameAt, frameQuaternion, type Frame } from '../world/planet'

/**
 * The ground the physics touches: a heightfield collider sampled from the same height function the
 * terrain draws, over a square patch around the rover, plus a collider for every rock big enough to
 * matter. On the little moon the patch lies on the tangent plane at its centre (turned to the local
 * vertical), its heights measured up from that plane — so the moon's curvature (the ground falls away by
 * ~2.4 m at the patch's edge) is in the heights. It is rebuilt (moved) when the rover nears its edge.
 */

export const PATCH_SIZE = 64 // m (96 before the moon was halved: the patch is flat-based, so it shrinks with the curvature)
export const PATCH_CELLS = 128 // 0.5 m cells: the nearest terrain chunks' resolution
export const PATCH_MOVE = 16 // rebuild when the rover is this far from the patch centre
const ROCK_MIN = 0.35 // m: smaller rocks are driven over (the wheels' raycasts ignore them anyway)

type P3 = { x: number; y: number; z: number }

/** The patch's centre on the datum sphere under world point p, and its frame. */
function patchFrame(p: P3) {
  const c = new THREE.Vector3(p.x, p.y, p.z).sub(CENTRE).normalize().multiplyScalar(PLANET_R).add(CENTRE)
  return { c, f: frameAt(c) }
}

/**
 * Heights for Rapier's heightfield, `(cells+1)²` samples in column-major order (columns along the local
 * east, rows along the local south), measured up from the tangent plane at the patch centre.
 */
export function patchHeights(f: Frame, size = PATCH_SIZE, cells = PATCH_CELLS, slot = false): Float32Array {
  const n = cells + 1
  const h = new Float32Array(n * n)
  const step = size / cells
  const up = f.up,
    e = f.east,
    s = f.south
  const R = PLANET_R
  for (let j = 0; j < n; j++) {
    const x = -size / 2 + j * step
    for (let i = 0; i < n; i++) {
      const z = -size / 2 + i * step
      // The point of the ground straight up (along the plane's normal) from this grid point, at height y
      // over the plane: its direction from the centre depends on y, so refine twice from the curvature
      // alone (the ground there is within centimetres after that).
      let y = -(x * x + z * z) / (2 * R)
      for (let it = 0; it < 2; it++) {
        let dx = up.x * (R + y) + e.x * x + s.x * z,
          dy = up.y * (R + y) + e.y * x + s.y * z,
          dz = up.z * (R + y) + e.z * x + s.z * z
        const l = Math.hypot(dx, dy, dz)
        dx /= l
        dy /= l
        dz /= l
        const r = R + heightAtDir(dx, dy, dz, 0.45, slot)
        y = Math.sqrt(Math.max(0, r * r - x * x - z * z)) - R
      }
      h[j * n + i] = y
    }
  }
  return h
}

export interface GroundPatch {
  c: THREE.Vector3
  f: Frame
  colliders: RAPIER.Collider[]
  /** The hidden cave's slot cut in it (only when the body is at its mouth or in it). */
  slot: boolean
}

/** What a patch is made of: its centre, heights and rocks (x, y, z, diameter). Computed here or in a worker. */
export interface PatchData {
  c: [number, number, number]
  heights: Float32Array
  rocks: Float32Array
  slot: boolean
}

/** Computes a patch's data (heights, rocks) — the expensive part: done in a worker in the app. */
export function patchData(p: P3, rocks = true): PatchData {
  const { c, f } = patchFrame(p)
  const half = PATCH_SIZE / 2
  const list: number[] = []
  const v = new THREE.Vector3()
  for (const r of rocks ? scatter(c, [], ROCK_MIN).flat() : []) {
    if (r.d < ROCK_MIN) continue
    v.set(r.x, r.y, r.z).sub(c)
    if (Math.abs(v.dot(f.east)) > half || Math.abs(v.dot(f.south)) > half) continue
    list.push(r.x, r.y, r.z, r.d)
  }
  const slot = caveSlotWanted(p.x, p.y, p.z)
  return { c: [c.x, c.y, c.z], heights: patchHeights(f, PATCH_SIZE, PATCH_CELLS, slot), rocks: new Float32Array(list), slot }
}

/** Turns patch data into colliders (cheap). */
export function makeGroundPatch(rapier: typeof RAPIER, world: RAPIER.World, d: PatchData): GroundPatch {
  const c = new THREE.Vector3(...d.c)
  const f = frameAt(c)
  const q = frameQuaternion(f)
  const desc = rapier.ColliderDesc.heightfield(PATCH_CELLS, PATCH_CELLS, d.heights, { x: PATCH_SIZE, y: 1, z: PATCH_SIZE })
    .setTranslation(c.x, c.y, c.z)
    .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    .setFriction(0.9)
  const colliders = [world.createCollider(desc)]
  // Rocks: squashed balls are a fair stand-in for a half-buried boulder.
  for (let k = 0; k < d.rocks.length; k += 4) {
    const rd = rapier.ColliderDesc.ball(d.rocks[k + 3] * 0.42)
      .setTranslation(d.rocks[k], d.rocks[k + 1], d.rocks[k + 2])
      .setFriction(0.8)
    colliders.push(world.createCollider(rd))
  }
  return { c, f, colliders, slot: d.slot }
}

/** Builds the patch (heightfield + rock colliders) under world point p, right away. */
export function buildGroundPatch(rapier: typeof RAPIER, world: RAPIER.World, p: P3, rocks = true): GroundPatch {
  return makeGroundPatch(rapier, world, patchData(p, rocks))
}

export function removeGroundPatch(world: RAPIER.World, p: GroundPatch) {
  for (const c of p.colliders) world.removeCollider(c, false)
}

/**
 * Keeps a ground patch under a moving body. With a worker, the next patch is computed off the main
 * thread as soon as the body is PATCH_EARLY from the centre (about 3 s of driving before it's needed) and
 * swapped in when ready, so driving never waits on it; without one (tests) it's built on the spot.
 */
export const PATCH_EARLY = 8 // m
const LEAD_MAX = PATCH_MOVE - PATCH_EARLY - 2 // m: how far ahead the next patch is centred, at most
export class GroundTracker {
  private patch: GroundPatch | null = null
  private pending: P3 | null = null
  private v = new THREE.Vector3()
  constructor(
    private rapier: typeof RAPIER,
    private world: RAPIER.World,
    private rocks = true, // rock colliders (off only in handling tests)
    private worker: Worker | null = null,
  ) {
    if (worker) {
      // Warm the worker up straight away (loading its code and filling its caches costs far more on the
      // first request), so the first real request comes back in time.
      worker.postMessage({ p: { x: 0, y: -2 * PLANET_R, z: 0 }, rocks: this.rocks })
      worker.onmessage = (e: MessageEvent<PatchData>) => {
        const d = e.data
        if (!this.pending) return
        const pc = patchFrame(this.pending).c
        if (Math.hypot(pc.x - d.c[0], pc.y - d.c[1], pc.z - d.c[2]) > 0.01) return
        this.pending = null
        const next = timed('patchSwap', () => makeGroundPatch(this.rapier, this.world, d))
        if (this.patch) removeGroundPatch(this.world, this.patch)
        this.patch = next
      }
    }
  }
  /** How far world point p is from the patch's centre (m, along its axes: the larger). */
  private offset(p: P3) {
    const g = this.patch
    if (!g) return Infinity
    this.v.set(p.x, p.y, p.z).sub(g.c)
    return Math.max(Math.abs(this.v.dot(g.f.east)), Math.abs(this.v.dot(g.f.south)))
  }
  /** `vel`: the body's velocity, to centre the next patch where it's heading. */
  update(p: P3, vel: P3 = { x: 0, y: 0, z: 0 }) {
    let off = this.offset(p)
    // At the hidden cave's mouth or down in it, the ground needs its slot; anywhere else it mustn't have it.
    if (this.patch && this.patch.slot !== caveSlotWanted(p.x, p.y, p.z)) off = Infinity
    // Too close to the edge (or nothing yet): build now — unless the next one is on its way and there is
    // still ground under the rover (the patch reaches 48 m out).
    if (off >= PATCH_MOVE && !(this.pending && off < PATCH_SIZE / 2 - 6 && off !== Infinity)) {
      if (this.patch) removeGroundPatch(this.world, this.patch)
      this.patch = timed('patchSync', () => buildGroundPatch(this.rapier, this.world, p, this.rocks))
      this.pending = null
      return true
    }
    // Getting there: ask the worker for the next one, centred ahead of the body — ~3 s ahead, but never
    // so far that the body would already be past the rebuild distance from it (at turbo, 3 s is 30 m).
    if (this.worker && off >= PATCH_EARLY && !this.pending) {
      const v = Math.hypot(vel.x, vel.y, vel.z)
      const k = v > 0 ? Math.min(3, LEAD_MAX / v) : 0
      const next = { x: p.x + vel.x * k, y: p.y + vel.y * k, z: p.z + vel.z * k }
      this.pending = next
      this.worker.postMessage({ p: next, rocks: this.rocks })
    }
    return false
  }
  dispose() {
    if (this.patch) removeGroundPatch(this.world, this.patch)
    this.patch = null
    if (this.worker) this.worker.onmessage = null
  }
}
