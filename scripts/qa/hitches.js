// Hitches while playing (dev server): every frame over 40 ms during start-up, a 25 s autodrive, with the
// number of shader programs before and after (a new program mid-game is a compile freeze).
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/hitches.js x
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
const progs = () => window.__cam.gl().info.programs.length
const log = []
let last = performance.now(),
  run = true,
  phase = 'loaded'
const t0 = performance.now()
const tick = () => {
  const t = performance.now()
  const d = t - last
  if (d > 40) log.push({ at: Math.round((t - t0) / 100) / 10, ms: Math.round(d), phase, progs: progs() })
  last = t
  if (run) requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
const out = { atLoad: progs() }
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
phase = 'reveal'
key('keydown', 'Space')
await sleep(80)
key('keyup', 'Space')
await sleep(5000)
out.afterReveal = progs()
phase = 'drive'
key('keydown', 'KeyQ')
await sleep(80)
key('keyup', 'KeyQ')
await sleep(25000)
run = false
out.end = progs()
const names = window.__cam.gl().info.programs.map((p) => p.name || p.cacheKey?.slice(0, 40))
out.log = log
out.names = names
return out
