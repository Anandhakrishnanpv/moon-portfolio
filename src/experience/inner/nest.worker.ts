/// <reference lib="webworker" />
import { buildNest } from './nestMesh'

// The nest's rock, meshed off the main thread, the blocks handed back as they come (null: that's all).
self.onmessage = () => {
  const out = self as unknown as Worker
  for (const b of buildNest()) if (b) out.postMessage(b, [b.pos.buffer, b.nrm.buffer, b.uv.buffer, b.glow.buffer])
  out.postMessage(null)
}
