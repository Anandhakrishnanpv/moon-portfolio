/// <reference lib="webworker" />
import { meshMatron } from './matronBody'

// Her body, meshed off the main thread (about three seconds of work).
self.onmessage = (e: MessageEvent<number>) => {
  const m = meshMatron(e.data)
  ;(self as unknown as Worker).postMessage(m, [m.pos.buffer, m.nrm.buffer, m.si.buffer, m.sw.buffer, m.look.buffer, m.idx.buffer])
}
