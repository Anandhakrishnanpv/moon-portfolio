/// <reference lib="webworker" />
import { buildChunk, type ChunkRequest } from './chunk'

// Terrain worker: builds chunk geometry off the main thread and hands the buffers back (transferred).
self.onmessage = (e: MessageEvent<ChunkRequest | null>) => {
  if (!e.data) return // (a nudge: TerrainSystem.ts)
  const data = buildChunk(e.data)
  ;(self as unknown as Worker).postMessage(data, [data.positions.buffer, data.normals.buffer, data.shade.buffer])
}
