// Frame cost while driving (production preview): autodrive for 20 s with the CPU profiled; frame-time
// percentiles and long frames. Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5211/?x=skipstart" scripts/qa/drivecost.js x
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(80)
key('keyup', 'Space')
await sleep(4000)
key('keydown', 'KeyQ')
await sleep(80)
key('keyup', 'KeyQ')
await sleep(1500)
const times = []
let last = performance.now(),
  run = true
const tick = () => {
  const t = performance.now()
  times.push(t - last)
  last = t
  if (run) requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
await profile('start')
await sleep(20000)
await profile('stop')
run = false
const s = [...times].sort((a, b) => a - b),
  q = (p) => Math.round(s[Math.floor(p * (s.length - 1))] * 10) / 10
return {
  frames: times.length,
  fps: Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0)),
  p50: q(0.5),
  p95: q(0.95),
  p99: q(0.99),
  max: q(1),
  over25: times.filter((t) => t > 25).length,
  over50: times.filter((t) => t > 50).length,
  heapMB: Math.round(performance.memory?.usedJSHeapSize / 1e6),
}
