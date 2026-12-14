import { buildChunk, chunkList, type ChunkKey } from './build'
import { CHUNK } from './consts'
import { CRACK_PAD, LIFT_PAD } from './layout'
import { NEAR_R } from './consts'

/**
 * Builds its share of the caves' chunks (build.ts) and posts each back as it's done; then `{ done: true }`. The
 * list of chunks is made here too (not on the main thread: a quarter of a second, while the lift comes down):
 * all of them, nearest the pad the lift is coming down to first, every n-th from i; first of all it posts how many
 * there are in all, and how many lie within NEAR_R of that pad (the lift lands once those are in: the rest follow).
 */
self.onmessage = (e: MessageEvent<{ i: number; n: number; gate: 'mouth' | 'crack' }>) => {
  const { i, n, gate } = e.data
  const pad = gate === 'crack' ? CRACK_PAD : LIFT_PAD
  const list = chunkList()
  const d2 = (k: ChunkKey) => ((k[0] + 0.5) * CHUNK - pad.x) ** 2 + ((k[1] + 0.5) * CHUNK - pad.y) ** 2 + ((k[2] + 0.5) * CHUNK - pad.z) ** 2
  list.sort((a, b) => d2(a) - d2(b))
  self.postMessage({ total: list.length, near: list.filter((k) => d2(k) < NEAR_R * NEAR_R).length })
  for (const key of list.filter((_, j) => j % n === i)) {
    const c = buildChunk(key)
    if (!c) {
      self.postMessage({ key, empty: true })
      continue
    }
    const t: Transferable[] = [c.rock.pos.buffer, c.rock.nrm.buffer, c.rock.bake.buffer, c.rock.idx.buffer]
    if (c.glow) t.push(c.glow.pos.buffer, c.glow.col.buffer, c.glow.idx.buffer)
    ;(self as unknown as Worker).postMessage({ key, chunk: c }, t)
  }
  self.postMessage({ done: true })
}
