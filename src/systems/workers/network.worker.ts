/// <reference lib="webworker" />
import type { NetworkRequest } from './network'

// (the ground's heights wait for its elevation model, terrain/heightfield.ts: a message sent meanwhile is queued)
const ready = import('./network')

/** The worker rovers' lanes (network.ts), planned off the main thread: posted back as flat arrays (transferred). */
self.onmessage = async (e: MessageEvent<NetworkRequest>) => {
  const { planLanes } = await ready
  const out = planLanes(e.data)
  ;(self as unknown as Worker).postMessage(
    out,
    out.flatMap((l) => [l.points.buffer, l.cum.buffer, l.ribbon.buffer]),
  )
}
