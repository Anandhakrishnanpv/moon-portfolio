import * as THREE from 'three'
import { timed } from '../../utils/perfMarks'
import { chunkIndex, SHADE_STRIDE, type ChunkData, type ChunkRequest } from './chunk'
import { KEY_DIRS } from '../world/sunClock'
import { contains, parseKey, RES, selectLeaves, type Node } from './quadtree'
import { dirFromFace, faceFlipped, PLANET_R } from './heightfield'
import { createTerrainMaterial } from './terrainMaterial'

/**
 * Streams the terrain: picks the quadtree leaves for the camera, builds missing chunks in a pool of
 * workers (nearest first), and swaps them in without holes — a chunk being replaced stays until the
 * ground it covers is fully drawn by its replacements.
 *
 * The chunks live in a few BatchedMeshes ("pages" of PAGE chunks): each page is drawn with one multi-draw
 * call (WebGL's WEBGL_multi_draw), every chunk in it still culled against the view. Every chunk has the
 * same layout, so a retired chunk's slot is simply refilled by the next (no reallocation).
 *
 * Why pages and not one batch: refilling a slot writes into the batch's buffers, and on Direct3D (Chrome's
 * ANGLE) a write into part of a buffer the GPU is still drawing from can cost a copy of the whole buffer.
 * With all ~360 slots in one batch that was ~85 MB of vertices and indices — a GPU stall of up to ~10 ms
 * for each chunk streamed in while driving. Pages of 40 keep every write's buffer ~9 MB.
 */
const MAX_CHUNKS = 360
const PAGE = 40
type Slot = { page: THREE.BatchedMesh; geo: number; inst: number }
export class TerrainSystem {
  readonly group = new THREE.Group()
  readonly material = createTerrainMaterial()
  private index: THREE.BufferAttribute
  private indexFlipped: THREE.BufferAttribute // (for the faces whose grid winds the other way)
  private workers: Worker[] = []
  private idle: Worker[] = []
  private queue: (ChunkRequest & { d: number })[] = []
  private pending = new Set<string>()
  private pages: THREE.BatchedMesh[] = []
  private meshes = new Map<string, Slot>() // chunk key → its slot
  private free: Slot[] = []
  private matrix = new THREE.Matrix4()
  private wanted: Node[] = []
  private dir: number[] = [0, 0, 0]
  private wantedKeys = new Set<string>()
  private lastPick = -1e9
  private keys: [number, number, number][]
  /** Fraction of the current set of chunks that's built (the loading screen shows it). */
  progress = 0

  constructor(keys: [number, number, number][] = KEY_DIRS, workers = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))) {
    this.keys = keys
    this.index = new THREE.BufferAttribute(chunkIndex(RES), 1)
    const flipped = chunkIndex(RES)
    for (let t = 0; t < flipped.length; t += 3) [flipped[t + 1], flipped[t + 2]] = [flipped[t + 2], flipped[t + 1]]
    this.indexFlipped = new THREE.BufferAttribute(flipped, 1)
    this.group.name = 'terrain'
    this.count = workers
    this.hire()
  }
  private count = 1
  private replied = false // has any worker answered yet
  private hiredAt = 0
  private patience = 8000 // ms
  private hire() {
    for (const w of this.workers) w.terminate()
    this.workers = []
    this.idle = []
    this.pending.clear()
    this.hiredAt = 0
    for (let i = 0; i < this.count; i++) {
      const w = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<ChunkData>) => this.onBuilt(w, e.data)
      this.workers.push(w)
      this.idle.push(w)
    }
  }

  /** Per frame: re-pick the chunks a few times a second, keep the workers busy, swap finished chunks. */
  /** `perFrame`: finished chunks to add this frame (all of them while loading; one once playing). */
  private readonly eye = new THREE.Vector3()
  update(camera: THREE.Camera, now = performance.now(), perFrame = 1) {
    this.eye.copy(camera.position)
    // Finished chunks, nearest first (the ground under the camera comes first).
    for (let n = 0; n < perFrame && this.built.length; n++) {
      const p = camera.position
      let k = 0,
        best = Infinity
      this.built.forEach((b, i) => {
        const d = Math.hypot(p.x - b.c.origin[0], p.y - b.c.origin[1], p.z - b.c.origin[2])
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
      this.wanted = selectLeaves(p.x, p.y, p.z)
      this.wantedKeys = new Set(this.wanted.map((n) => n.key))
      this.queue = []
      const waiting = new Set(this.built.map((b) => b.c.key)) // built, not yet added
      for (const n of this.wanted) {
        if (this.meshes.has(n.key) || this.pending.has(n.key) || waiting.has(n.key)) continue
        dirFromFace(n.face, n.u0 + n.size / 2, n.v0 + n.size / 2, this.dir)
        const d = Math.hypot(p.x - this.dir[0] * PLANET_R, p.y - (this.dir[1] - 1) * PLANET_R, p.z - this.dir[2] * PLANET_R)
        this.queue.push({ key: n.key, face: n.face, u0: n.u0, v0: n.v0, size: n.size, res: RES, keys: this.keys, d })
      }
      this.queue.sort((a, b) => b.d - a.d) // nearest last (popped first)
      timed('retire', () => this.retire())
      let ready = 0
      for (const n of this.wanted) if (this.meshes.has(n.key)) ready++
      this.progress = ready / Math.max(1, this.wanted.length)
      // Until the first chunk comes, the workers are watched: now and then their script failed to start (or
      // sat on its first message), none ever answered and the loader stayed at 0%. Nudged, then replaced.
      if (!this.replied && this.pending.size) {
        this.hiredAt ||= now
        for (const w of this.workers) w.postMessage(null)
        if (now - this.hiredAt > this.patience) {
          this.patience *= 2
          this.hire()
        }
      }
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
    this.replied = true
    this.idle.push(w)
    this.pending.delete(c.key)
    this.built.push({ w, c })
  }
  private addChunk(c: ChunkData) {
    if (this.meshes.has(c.key)) return // (already there: never two copies of a chunk)
    if (this.meshes.size >= MAX_CHUNKS) this.evict()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(c.positions, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(c.normals, 3))
    // (the 8 numbers a vertex as two vec4s: horizons toward key hours 0–3, then 4–6 and freshness: chunk.ts —
    // a byte each, as the one vec2 of floats was before the Sun moved: the vertex fetch is what they cost the GPU.
    // The horizons as angles (over a right angle: ~0.7° a step, against the shader's 1.4° soft edge), the
    // freshness over 4)
    const nv = c.shade.length / SHADE_STRIDE
    const ha = new Int8Array(nv * 4),
      hb = new Int8Array(nv * 4)
    const ang = (t: number) => Math.round((Math.atan(t) / (Math.PI / 2)) * 127)
    for (let i = 0, j = i * SHADE_STRIDE; i < nv; i++, j = i * SHADE_STRIDE) {
      for (let k = 0; k < 4; k++) ha[i * 4 + k] = ang(c.shade[j + k])
      for (let k = 0; k < 3; k++) hb[i * 4 + k] = ang(c.shade[j + 4 + k])
      hb[i * 4 + 3] = Math.round(Math.max(-1, Math.min(1, c.shade[j + 7] / 4)) * 127)
    }
    g.setAttribute('aHorA', new THREE.BufferAttribute(ha, 4, true))
    g.setAttribute('aHorB', new THREE.BufferAttribute(hb, 4, true))
    g.setIndex(faceFlipped(parseKey(c.key).face) ? this.indexFlipped : this.index)
    // Exact bounds (the batch culls each chunk against the view with them; computing them would scan it).
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...c.min), new THREE.Vector3(...c.max))
    g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere())
    // Into a free slot (refilled in place), or a new one in a page with room (a new page if none has).
    let slot = this.free.pop()
    if (slot) {
      slot.page.setGeometryAt(slot.geo, g)
      slot.page.setVisibleAt(slot.inst, true)
    } else {
      if (this.meshes.size >= MAX_CHUNKS) return // (never: ~190 chunks are wanted at most, the rest can be evicted)
      let page = this.pages[this.pages.length - 1]
      if (!page || page.instanceCount >= PAGE) page = this.addPage()
      const geo = page.addGeometry(g, g.attributes.position.count, this.index.count)
      slot = { page, geo, inst: page.addInstance(geo) }
    }
    slot.page.setMatrixAt(slot.inst, this.matrix.makeTranslation(c.origin[0], c.origin[1], c.origin[2]))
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
        m.page.setVisibleAt(m.inst, false)
        this.free.push(m)
        this.meshes.delete(key)
      }
    }
  }

  /**
   * Full: the farthest chunk no longer wanted goes, covered or not. After a jump across the moon (down the Crack and up
   * at the cave's mouth) the old place's chunks waited for their cover, the cover waited for room, and neither ever came:
   * the new place kept its coarse ground over the fine, and the workers built the same chunks for ever (2026-12-15).
   */
  private evict() {
    let far: string | null = null,
      best = -1
    for (const key of this.meshes.keys()) {
      if (this.wantedKeys.has(key)) continue
      const n = parseKey(key)
      dirFromFace(n.face, n.u0 + n.size / 2, n.v0 + n.size / 2, this.dir)
      const d = Math.hypot(this.eye.x - this.dir[0] * PLANET_R, this.eye.y - (this.dir[1] - 1) * PLANET_R, this.eye.z - this.dir[2] * PLANET_R)
      if (d > best) {
        best = d
        far = key
      }
    }
    if (far === null) return
    const m = this.meshes.get(far)!
    m.page.setVisibleAt(m.inst, false)
    this.free.push(m)
    this.meshes.delete(far)
  }

  private addPage() {
    const verts = (RES + 1) * (RES + 1) + 4 * (RES + 1)
    const page = new THREE.BatchedMesh(PAGE, PAGE * verts, PAGE * this.index.count, this.material)
    page.frustumCulled = false // (culled per chunk instead)
    page.receiveShadow = true
    page.name = 'terrain-chunks'
    this.pages.push(page)
    this.group.add(page)
    return page
  }

  get chunkCount() {
    return this.meshes.size
  }

  dispose() {
    for (const w of this.workers) w.terminate()
    for (const p of this.pages) p.dispose()
    this.material.dispose()
  }
}
