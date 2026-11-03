/// <reference lib="webworker" />
import { patchData } from './groundPatch'

// Physics-ground worker: computes the next ground patch (heights and rocks) off the main thread.
self.onmessage = (e: MessageEvent<{ cx: number; cz: number; rocks: boolean }>) => {
  const d = patchData(e.data.cx, e.data.cz, e.data.rocks)
  ;(self as unknown as Worker).postMessage(d, [d.heights.buffer, d.rocks.buffer])
}
