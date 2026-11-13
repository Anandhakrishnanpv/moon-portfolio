// Stutter: frame times over a 15 s turbo drive (crossing rock cells, physics patches, terrain chunks).
// (The heap is read every 30th frame: reading it every frame cost ~10% of the main thread.)
// It turns away from the lunar lander first and weaves a little as it goes (driving straight from the
// start ran into the lander within seconds, which hid the stutter: the rover just stopped).
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
// Skip the opening, and wait until it has handed over (the controls are locked until then: body[data-stage]).
for (let i = 0; i < 80; i++) {
  dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))
  dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
  await sleep(250)
  if (document.body.dataset.stage === 'done') break
}
await sleep(1500)
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }))
await sleep(1600)
dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA' }))
dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
// A gentle weave: a little left, a little right, all the way.
let weave = 0
const weaver = setInterval(() => {
  const k = weave++ % 4 === 1 ? 'KeyA' : weave % 4 === 3 ? 'KeyD' : null
  if (k) { dispatchEvent(new KeyboardEvent('keydown', { code: k })); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: k })), 350) }
}, 1200)
await sleep(1500)
if (window.__qaProfile) await profile('start')
const times = [], starts = [], heap = []
let last = performance.now()
const t0 = last
await new Promise((res) => { const f = () => { const t = performance.now(); starts.push(last); times.push(t - last); heap.push(performance.memory && times.length % 30 === 0 ? performance.memory.usedJSHeapSize : heap[heap.length - 1] ?? 0); last = t; if (t - t0 < 15000) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) })
clearInterval(weaver)
if (window.__qaProfile) await profile('stop')
const s = [...times].sort((a, b) => a - b)
const q = (p) => +s[Math.floor(s.length * p)].toFixed(1)
const marks = window.__marks || []
const long = times.map((d, i) => ({ d, a: starts[i], i })).filter((f) => f.d > 50).map((f) => ({ gcMB: f.i > 0 ? +((heap[f.i - 1] - heap[f.i]) / 1e6).toFixed(1) : 0, ms: +f.d.toFixed(0), at: +((f.a - t0) / 1000).toFixed(2), work: marks.filter((m) => m.t >= f.a - 2 && m.t <= f.a + f.d).map((m) => `${m.name}:${m.ms.toFixed(0)}`).join(' ') }))
const growMBs = heap.length > 1 ? +(((Math.max(...heap) - heap[0]) / 1e6) / 15).toFixed(2) : 0
const R = window.__rover
return { travelled: R ? +R.pose.current.position.distanceTo(R.pose.current.position.clone().set(0, 0, 0)).toFixed(0) : null, speed: R ? +R.pose.current.speed.toFixed(1) : null, growMBs, long, gpu: window.__gpu, res: window.__resScale ?? 1, frames: times.length, fps: +(times.length / 15).toFixed(1), median: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[s.length - 1].toFixed(1), over50: times.filter((t) => t > 50).length, over100: times.filter((t) => t > 100).length }
