/**
 * GPU timing (EXT_disjoint_timer_query_webgl2): how long the GPU spends on a named part of the frame,
 * averaged (ms). The resolution controller reads it to tell a GPU-bound frame from a CPU-bound one; in dev
 * it's also in `window.__gpu` for profiling (docs/PERFORMANCE.md). Where the extension is missing (Safari,
 * Firefox), nothing is measured and the controller works from missed frames alone.
 */
import { flag } from '../stores/profileFlags'

type Q = { q: WebGLQuery; name: string }
const pending: Q[] = []
const avg: Record<string, number> = {}
let ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null
let gl2: WebGL2RenderingContext | null = null

export function gpuBegin(gl: WebGL2RenderingContext, name: string): Q | null {
  if (flag('notimer')) return null
  if (gl2 !== gl) {
    gl2 = gl
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    Object.assign(window, { __gpu: avg }) // (read by the QA scripts)
  }
  if (!ext || pending.length > 12) return null
  const q = gl.createQuery()!
  gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
  return { q, name }
}

export function gpuEnd(t: Q | null) {
  if (!t || !gl2 || !ext) return
  gl2.endQuery(ext.TIME_ELAPSED_EXT)
  pending.push(t)
}

/** The GPU's time for the whole frame (ms), or 0 when it isn't measured. */
export function gpuFrameMs() {
  return avg.scene === undefined ? 0 : avg.scene + (avg.blit ?? 0)
}

/** Collects finished results (call once a frame). */
export function gpuPoll() {
  if (!gl2 || !ext) return
  const disjoint = gl2.getParameter(ext.GPU_DISJOINT_EXT)
  while (pending.length && gl2.getQueryParameter(pending[0].q, gl2.QUERY_RESULT_AVAILABLE)) {
    const t = pending.shift()!
    if (!disjoint) {
      const ms = gl2.getQueryParameter(t.q, gl2.QUERY_RESULT) / 1e6
      avg[t.name] = avg[t.name] === undefined ? ms : avg[t.name] * 0.95 + ms * 0.05
    }
    gl2.deleteQuery(t.q)
  }
}
