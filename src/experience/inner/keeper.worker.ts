/// <reference lib="webworker" />
import { meshBody } from './matronBody'
import { KEEPER } from './keeperBody'

// A Keeper's body, meshed off the main thread at two levels of detail: near, and further off.
self.onmessage = (e: MessageEvent<[number, number]>) => {
  const [hi, lo] = e.data.map((h) => meshBody(KEEPER, h))
  const t = (m: typeof hi) => [m.pos.buffer, m.nrm.buffer, m.si.buffer, m.sw.buffer, m.look.buffer, m.idx.buffer]
  ;(self as unknown as Worker).postMessage([hi, lo], [...t(hi), ...t(lo)])
}
