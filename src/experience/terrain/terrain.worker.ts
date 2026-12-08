/// <reference lib="webworker" />
import type { ChunkRequest } from './chunk'

// (the handler is set before the ground loads — it waits for NASA's elevation model, terrain/heightfield.ts —
// so a message sent meanwhile is queued here, not lost)
const ready = import('./chunk')

// Terrain worker: builds chunk geometry off the main thread and hands the buffers back (transferred).
self.onmessage = async (e: MessageEvent<ChunkRequest | null>) => {
  if (!e.data) return // (a nudge: TerrainSystem.ts)
  const { buildChunk } = await ready
  const data = buildChunk(e.data)
  ;(self as unknown as Worker).postMessage(data, [data.positions.buffer, data.normals.buffer, data.shade.buffer])
}
