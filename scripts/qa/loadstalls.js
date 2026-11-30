// The launch page while the world loads: long tasks and frame gaps until the moon from orbit is up (run with ?x=withstart).
// Loading on the launch page: long tasks and frame gaps from the start until the moon is up.
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const long = []
new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true })
const gaps = []
let last = performance.now()
const f = (t) => { if (t - last > 50) gaps.push([Math.round(last), Math.round(t - last)]); last = t; if (!(window.__orbit && window.__orbit.ready)) requestAnimationFrame(f) }
requestAnimationFrame(f)
const t0 = performance.now()
for (let i = 0; i < 200 && !(window.__orbit && window.__orbit.ready); i++) await wait(250)
console.log('ready after', Math.round(performance.now() - t0), 'ms')
console.log('long tasks >100ms:', JSON.stringify(long.filter((x) => x[1] > 100)))
console.log('long total', long.reduce((a, b) => a + b[1], 0), 'count', long.length)
console.log('frame gaps >100ms:', JSON.stringify(gaps.filter((x) => x[1] > 100)))
