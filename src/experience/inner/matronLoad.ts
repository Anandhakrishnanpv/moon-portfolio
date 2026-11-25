import { useEffect, useState } from 'react'
import { GPU } from '../../app/gpu'
import { meshMatron, type MatronMesh } from './matronBody'

/** Her body, meshed once (in a worker) for everything that wears it: the Matron, and her brood (Scares.tsx). */
let body: Promise<MatronMesh> | null = null
const load = () =>
  (body ??= new Promise((done) => {
    const w = new Worker(new URL('./matron.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<MatronMesh>) => {
      done(e.data)
      w.terminate()
    }
    w.onerror = () => done(meshMatron(0.02))
    w.postMessage(GPU.mobile ? 0.02 : 0.0135) // (her cells' size, m)
  }))
export function useMatronBody() {
  const [b, set] = useState<MatronMesh | null>(null)
  useEffect(() => {
    let dead = false
    load().then((m) => !dead && set(m))
    return () => {
      dead = true
    }
  }, [])
  return b
}
