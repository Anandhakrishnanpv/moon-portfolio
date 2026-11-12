import { create } from 'zustand'
import { GPU } from './gpu'
import { flag } from '../stores/profileFlags'

/**
 * When the 3D world can't run, the portfolio is shown as a page instead (content/PortfolioDocument.tsx,
 * already in index.html): the browser has no WebGL 2, the 3D scene failed while starting, or the GPU
 * dropped the context and didn't give it back. `reason` says which; once set, it stays for the visit.
 */
export type Reason = 'nowebgl2' | 'error' | 'contextlost'
export const useFallback = create<{ reason: Reason | null; fail: (r: Reason) => void }>((set, get) => ({
  reason: !GPU.webgl2 || flag('nowebgl') ? 'nowebgl2' : null,
  fail: (r) => {
    if (!get().reason) set({ reason: r })
  },
}))

/** Watches the canvas: a context lost and not restored within 5 s turns to the page. */
export function watchContext(canvas: HTMLCanvasElement) {
  let timer = 0
  canvas.addEventListener('webglcontextlost', () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => useFallback.getState().fail('contextlost'), 5000)
  })
  canvas.addEventListener('webglcontextrestored', () => clearTimeout(timer))
}
