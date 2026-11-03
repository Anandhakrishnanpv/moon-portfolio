import type * as THREE from 'three'

/**
 * Measured performance figures for the developer dashboard (components/DevDashboard.tsx), written by the
 * render pipeline every frame (RenderPipeline.tsx) — outside React, read by the dashboard on its own timer.
 * Only what the browser can actually measure; anything it can't is null (shown as "unavailable").
 */
export const devStats = {
  /** Frame-to-frame times (ms), the last 240 frames, newest last. */
  frames: [] as number[],
  /** Main-thread time spent on the frame's rendering (ms, from the pipeline's start to the end of its draws). */
  renderCpuMs: 0,
  /** The scene pass's counters (three.js's own counters for that pass only, not the final blit). */
  calls: 0,
  triangles: 0,
  points: 0,
  lines: 0,
  /** Seconds from navigation start to the game being shown (the loader handing over); null until then. */
  loadSeconds: null as number | null,
  /** FPS each second, the last 120 seconds. */
  history: [] as number[],
}

let secondStart = 0,
  secondFrames = 0
/** Records one frame (`ms` since the last). */
export function recordFrame(ms: number, now: number) {
  const f = devStats.frames
  f.push(ms)
  if (f.length > 240) f.shift()
  if (!secondStart) secondStart = now
  secondFrames++
  if (now - secondStart >= 1000) {
    devStats.history.push((secondFrames * 1000) / (now - secondStart))
    if (devStats.history.length > 120) devStats.history.shift()
    secondStart = now
    secondFrames = 0
  }
}

/** The renderer and scene, for the dashboard's counters (set when the canvas is created). */
export const dashTarget = { gl: null as THREE.WebGLRenderer | null, scene: null as THREE.Scene | null }
