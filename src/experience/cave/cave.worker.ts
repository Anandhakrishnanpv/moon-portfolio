import { buildChunk, type ChunkKey } from './build'

/** Builds the chunks it's given (build.ts) and posts each back as it's done; then `{ done: true }`. */
self.onmessage = (e: MessageEvent<{ keys: ChunkKey[] }>) => {
  for (const key of e.data.keys) {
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
