import * as THREE from 'three'
import { timed } from '../../utils/perfMarks'
import { chunkIndex, type ChunkData, type ChunkRequest } from './chunk'
import { contains, parseKey, RES, selectLeaves, type Node } from './quadtree'
import { heightAt } from './heightfield'
import { createTerrainMaterial, lodUniforms } from './terrainMaterial'

/**
 * Streams the terrain: picks the quadtree leaves for the camera, builds missing chunks in a pool of
 * workers (nearest first), and swaps them in without holes — a chunk being replaced stays until the
 * ground it covers is fully drawn by its replacements.
 *
 * All chunks live in one BatchedMesh: ~180 chunks are drawn with a single multi-draw call (WebGL's
 * WEBGL_multi_draw) instead of ~180 draw calls, each still culled against the view. Every chunk has the
 * same layout, so a retired chunk's slot is simply refilled by the next (no reallocation).
 */
const MAX_CHUNKS = 280
export class TerrainSystem {
  readonly group = new THREE.Group()
  readonly material = createTerrainMaterial()
  private index: THREE.BufferAttribute
  private workers: Worker[] = []
  private idle: Worker[] = []
  private queue: (ChunkRequest & { d: number })[] = []
  private pending = new Set<string>()
  private batch: THREE.BatchedMesh
  private meshes = new Map<string, { geo: number; inst: number }>() // chunk key → its slot
  private free: { geo: number; inst: number }[] = []
  private matrix = new THREE.Matrix4()
  private wanted: Node[] = []
  private wantedKeys = new Set<string>()
  private lastPick = -1e9
  private sun: [number, number, number]
  /** Fraction of the current set of chunks that's built (the loading screen shows it). */
  progress = 0

  constructor(sun: THREE.Vector3, workers = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))) {
    this.sun = [sun.x, sun.y, sun.z]
    this.index = new THREE.BufferAttribute(chunkIndex(RES), 1)
    this.group.name = 'terrain'
    const verts = (RES + 1) * (RES + 1) + 4 * (RES + 1)
    this.batch = new THREE.BatchedMesh(MAX_CHUNKS, MAX_CHUNKS * verts, MAX_CHUNKS * this.index.count, this.material)
    this.batch.frustumCulled = false // (culled per chunk instead)
    this.batch.receiveShadow = true
    this.batch.name = 'terrain-chunks'
    this.group.add(this.batch)
    for (let i = 0; i < workers; i++) {
      const w = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<ChunkData>) => this.onBuilt(w, e.data)
      this.workers.push(w)
      this.idle.push(w)
    }
  }

  /** Per frame: re-pick the chunks a few times a second, keep the workers busy, swap finished chunks. */
  /** `perFrame`: finished chunks to add this frame (all of them while loading; one once playing). */
  update(camera: THREE.Camera, now = performance.now(), perFrame = 1) {
    // Finished chunks, nearest first (the ground under the camera comes first).
    for (let n = 0; n < perFrame && this.built.length; n++) {
      const p = camera.position
      let k = 0,
        best = Infinity
      this.built.forEach((b, i) => {
        const d = Math.hypot(p.x - (b.c.x0 + b.c.size / 2), p.z - (b.c.z0 + b.c.size / 2))
        if (d < best) {
          best = d
          k = i
        }
      })
      const [{ c }] = this.built.splice(k, 1)
      if (this.wantedKeys.has(c.key) || this.meshes.size === 0) timed('chunk', () => this.addChunk(c))
    }
    if (now - this.lastPick > 200) {
      this.lastPick = now
      const p = camera.position
      const above = p.y - heightAt(p.x, p.z, 8)
      this.wanted = selectLeaves(p.x, above, p.z)
      // The morph in the shader must use the same camera the chunks were picked for.
      lodUniforms.uLodCam.value.set(p.x, Math.max(0, above), p.z)
      this.wantedKeys = new Set(this.wanted.map((n) => n.key))
      this.queue = []
      const waiting = new Set(this.built.map((b) => b.c.key)) // built, not yet added
      for (const n of this.wanted) {
        if (this.meshes.has(n.key) || this.pending.has(n.key) || waiting.has(n.key)) continue
        const d = Math.hypot(p.x - (n.x0 + n.size / 2), p.z - (n.z0 + n.size / 2))
        this.queue.push({ key: n.key, x0: n.x0, z0: n.z0, size: n.size, res: RES, sun: this.sun, d })
      }
      this.queue.sort((a, b) => b.d - a.d) // nearest last (popped first)
      timed('retire', () => this.retire())
      let ready = 0
      for (const n of this.wanted) if (this.meshes.has(n.key)) ready++
      this.progress = ready / Math.max(1, this.wanted.length)
    }
    while (this.idle.length && this.queue.length) {
      const job = this.queue.pop()!
      const w = this.idle.pop()!
      this.pending.add(job.key)
      const { d, ...req } = job // d only ranks the queue
      w.postMessage(req)
    }
  }

  // Finished chunks wait here and are added one per frame: when several workers finish together, adding
  // them all at once (and uploading them to the GPU in the same frame) made a visible hitch.
  private built: { w: Worker; c: ChunkData }[] = []
  private onBuilt(w: Worker, c: ChunkData) {
    this.idle.push(w)
    this.pending.delete(c.key)
    this.built.push({ w, c })
  }
  private addChunk(c: ChunkData) {
    if (this.meshes.has(c.key)) return // (already there: never two copies of a chunk)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(c.positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(c.normals, 3))
    g.setAttribute('aShade', new THREE.BufferAttribute(c.shade, 2))
    g.setAttribute('aMorph', new THREE.BufferAttribute(c.morph, 4))
    // The chunk's size (where it morphs), per vertex: a shared material can't take a per-chunk uniform.
    g.setAttribute('aChunkSize', new THREE.BufferAttribute(new Float32Array(c.positions.length / 3).fill(c.size), 1))
    g.setIndex(this.index)
    // Exact bounds (the batch culls each chunk against the view with them; computing them would scan it).
    g.boundingBox = new THREE.Box3(new THREE.Vector3(0, c.minY, 0), new THREE.Vector3(c.size, c.maxY, c.size))
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere())
    // Into a free slot (refilled in place), or a new one while the batch still has room.
    let slot = this.free.pop()
    if (slot) {
      this.batch.setGeometryAt(slot.geo, g)
      this.batch.setVisibleAt(slot.inst, true)
    } else {
      if (this.meshes.size >= MAX_CHUNKS) return // (never in practice: ~180 chunks at most)
      const geo = this.batch.addGeometry(g, g.attributes.position.count, this.index.count)
      slot = { geo, inst: this.batch.addInstance(geo) }
    }
    this.batch.setMatrixAt(slot.inst, this.matrix.makeTranslation(c.x0, 0, c.z0))
    this.meshes.set(c.key, slot)
    this.retire()
  }

  /** Remove chunks that aren't wanted any more, once the ground they cover is drawn by wanted chunks. */
  private retire() {
    for (const [key, m] of this.meshes) {
      if (this.wantedKeys.has(key)) continue
      const node = parseKey(key)
      // Merged into a coarser chunk that's ready, or split into finer ones that are all ready.
      const covering = this.wanted.filter((w) => contains(w, node) || contains(node, w))
      const covered = covering.length > 0 && covering.every((w) => this.meshes.has(w.key))
      const offMap = covering.length === 0
      if (covered || offMap) {
        this.batch.setVisibleAt(m.inst, false)
        this.free.push(m)
        this.meshes.delete(key)
      }
    }
  }

  get chunkCount() {
    return this.meshes.size
  }

  dispose() {
    for (const w of this.workers) w.terminate()
    this.batch.dispose()
    this.material.dispose()
  }
}
