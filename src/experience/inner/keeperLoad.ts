import { useEffect, useState } from 'react'
import { GPU } from '../../app/gpu'
import type { BodyMesh } from './matronBody'

/** A Keeper's body, meshed once (in a worker) for all of them: near and far detail (keeper.ts). */
let body: Promise<[BodyMesh, BodyMesh]> | null = null
const load = () =>
  (body ??= new Promise((done) => {
    const w = new Worker(new URL('./keeper.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<[BodyMesh, BodyMesh]>) => {
      done(e.data)
      w.terminate()
    }
    // (the cells' size, m: finer near; a phone gets the far one's)
    w.postMessage(GPU.mobile ? [0.015, 0.026] : [0.0105, 0.02])
  }))
export function useKeeperBody() {
  const [b, set] = useState<[BodyMesh, BodyMesh] | null>(null)
  useEffect(() => {
    let dead = false
    void load().then((m) => !dead && set(m))
    return () => {
      dead = true
    }
  }, [])
  return b
}
