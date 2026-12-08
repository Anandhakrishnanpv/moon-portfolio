/// <reference lib="webworker" />
// (the handler is set before the ground loads — it waits for NASA's elevation model, terrain/heightfield.ts —
// so a message sent meanwhile is queued here, not lost)
const ready = import('./groundPatch')

// Physics-ground worker: computes the next ground patch (heights and rocks) off the main thread.
self.onmessage = async (e: MessageEvent<{ p: { x: number; y: number; z: number }; rocks: boolean }>) => {
  const { patchData } = await ready
  const d = patchData(e.data.p, e.data.rocks)
  ;(self as unknown as Worker).postMessage(d, [d.heights.buffer, d.rocks.buffer])
}
