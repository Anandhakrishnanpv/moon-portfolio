/**
 * Dev-only timeline marks: what heavy work ran when, so a long frame can be traced to its cause
 * (scripts/qa/stutter.js reports the marks inside each frame over 50 ms). No-ops in production.
 */
const marks: { t: number; name: string; ms: number }[] = []
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __marks: marks })

/** Runs `fn`, recording its name and duration. */
export function timed<T>(name: string, fn: () => T): T {
  if (!import.meta.env.DEV) return fn()
  const t = performance.now()
  const r = fn()
  marks.push({ t, name, ms: performance.now() - t })
  if (marks.length > 5000) marks.splice(0, 2500)
  return r
}
