import type RAPIER from '@dimforge/rapier3d-compat'
import { timed } from '../../utils/perfMarks'
import { heightAt } from '../terrain/heightfield'
import { scatter } from '../terrain/rockScatter'

/**
 * The ground the physics touches: a heightfield collider sampled from the same `heightAt` the terrain
 * draws, over a square patch around the rover, plus a collider for every rock big enough to matter.
 * The world is unbounded, so the patch is rebuilt (moved) when the rover nears its edge.
 */

export const PATCH_SIZE = 96 // m
export const PATCH_CELLS = 192 // 0.5 m cells: the nearest terrain chunks' resolution
export const PATCH_MOVE = 24 // rebuild when the rover is this far from the patch centre
const ROCK_MIN = 0.35 // m: smaller rocks are driven over (the wheels' raycasts ignore them anyway)

/**
 * Heights for Rapier's heightfield, `(cells+1)²` samples in column-major order (rows run along z,
 * columns along x), the field centred on (cx, cz) and spanning `size` on each side.
 */
export function patchHeights(cx: number, cz: number, size = PATCH_SIZE, cells = PATCH_CELLS): Float32Array {
  const n = cells + 1
  const h = new Float32Array(n * n)
  const step = size / cells
  for (let j = 0; j < n; j++) {
    const x = cx - size / 2 + j * step
    for (let i = 0; i < n; i++) h[j * n + i] = heightAt(x, cz - size / 2 + i * step, 0.45)
  }
  return h
}

export interface GroundPatch {
  cx: number
  cz: number
  colliders: RAPIER.Collider[]
}

/** What a patch is made of: its heights and its rocks (x, y, z, diameter). Computed here or in a worker. */
export interface PatchData {
  cx: number
  cz: number
  heights: Float32Array
  rocks: Float32Array
}

/** The 8 m cell centre nearest (x, z): patches sit on a coarse grid so they can be reused. */
export const patchCentre = (x: number, z: number) => [Math.round(x / 8) * 8, Math.round(z / 8) * 8] as const

/** Computes a patch's data (heights, rocks) — the expensive part (~170 ms): done in a worker in the app. */
export function patchData(cx: number, cz: number, rocks = true): PatchData {
  const half = PATCH_SIZE / 2
  const list: number[] = []
  for (const r of rocks ? scatter(cx, cz, []).flat() : []) {
    if (r.d < ROCK_MIN || Math.abs(r.x - cx) > half || Math.abs(r.z - cz) > half) continue
    list.push(r.x, r.y, r.z, r.d)
  }
  return { cx, cz, heights: patchHeights(cx, cz), rocks: new Float32Array(list) }
}

/** Turns patch data into colliders (cheap). */
export function makeGroundPatch(rapier: typeof RAPIER, world: RAPIER.World, d: PatchData): GroundPatch {
  const desc = rapier.ColliderDesc.heightfield(PATCH_CELLS, PATCH_CELLS, d.heights, { x: PATCH_SIZE, y: 1, z: PATCH_SIZE })
    .setTranslation(d.cx, 0, d.cz)
    .setFriction(0.9)
  const colliders = [world.createCollider(desc)]
  // Rocks: squashed balls are a fair stand-in for a half-buried boulder.
  for (let k = 0; k < d.rocks.length; k += 4) {
    const rd = rapier.ColliderDesc.ball(d.rocks[k + 3] * 0.42)
      .setTranslation(d.rocks[k], d.rocks[k + 1], d.rocks[k + 2])
      .setFriction(0.8)
    colliders.push(world.createCollider(rd))
  }
  return { cx: d.cx, cz: d.cz, colliders }
}

/** Builds the patch (heightfield + rock colliders) centred on the 8 m cell nearest (x, z), right away. */
export function buildGroundPatch(rapier: typeof RAPIER, world: RAPIER.World, x: number, z: number, rocks = true): GroundPatch {
  const [cx, cz] = patchCentre(x, z)
  return makeGroundPatch(rapier, world, patchData(cx, cz, rocks))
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
export class GroundTracker {
  private patch: GroundPatch | null = null
  private pending: { cx: number; cz: number } | null = null
  constructor(
    private rapier: typeof RAPIER,
    private world: RAPIER.World,
    private rocks = true, // rock colliders (off only in handling tests)
    private worker: Worker | null = null,
  ) {
    if (worker) {
      // Warm the worker up straight away (loading its code and filling its caches costs far more on the
      // first request), so the first real request comes back in time.
      worker.postMessage({ cx: 1e7, cz: 1e7, rocks: this.rocks })
      worker.onmessage = (e: MessageEvent<PatchData>) => {
        const d = e.data
        if (!this.pending || d.cx !== this.pending.cx || d.cz !== this.pending.cz) return
        this.pending = null
        const next = timed('patchSwap', () => makeGroundPatch(this.rapier, this.world, d))
        if (this.patch) removeGroundPatch(this.world, this.patch)
        this.patch = next
      }
    }
  }
  /** `vx, vz`: the body's velocity, to centre the next patch where it's heading. */
  update(x: number, z: number, vx = 0, vz = 0) {
    const p = this.patch
    const off = p ? Math.max(Math.abs(x - p.cx), Math.abs(z - p.cz)) : Infinity
    // Too close to the edge (or nothing yet): build now — unless the next one is on its way and there is
    // still ground under the rover (the patch reaches 48 m out).
    if (off >= PATCH_MOVE && !(this.pending && off < PATCH_SIZE / 2 - 6)) {
      if (p) removeGroundPatch(this.world, p)
      this.patch = timed('patchSync', () => buildGroundPatch(this.rapier, this.world, x, z, this.rocks))
      this.pending = null
      return true
    }
    // Getting there: ask the worker for the next one, centred ahead of the body.
    if (this.worker && off >= PATCH_EARLY && !this.pending) {
      const [cx, cz] = patchCentre(x + vx * 3, z + vz * 3)
      if (cx !== p!.cx || cz !== p!.cz) {
        this.pending = { cx, cz }
        this.worker.postMessage({ cx, cz, rocks: this.rocks })
      }
    }
    return false
  }
  dispose() {
    if (this.patch) removeGroundPatch(this.world, this.patch)
    this.patch = null
    if (this.worker) this.worker.onmessage = null
  }
}
