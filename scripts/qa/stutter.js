// Stutter: frame times over a 15 s turbo drive (crossing rock cells, physics patches, terrain chunks).
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })) // skip the opening
dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }))
await sleep(1500)
dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }))
dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' }))
await sleep(1500)
if (window.__qaProfile) await profile('start')
const times = [], starts = [], heap = []
let last = performance.now()
const t0 = last
await new Promise((res) => { const f = () => { const t = performance.now(); starts.push(last); times.push(t - last); heap.push(performance.memory ? performance.memory.usedJSHeapSize : 0); last = t; if (t - t0 < 15000) requestAnimationFrame(f); else res() }; requestAnimationFrame(f) })
if (window.__qaProfile) await profile('stop')
const s = [...times].sort((a, b) => a - b)
const q = (p) => +s[Math.floor(s.length * p)].toFixed(1)
const marks = window.__marks || []
const long = times.map((d, i) => ({ d, a: starts[i], i })).filter((f) => f.d > 50).map((f) => ({ gcMB: f.i > 0 ? +((heap[f.i - 1] - heap[f.i]) / 1e6).toFixed(1) : 0, ms: +f.d.toFixed(0), at: +((f.a - t0) / 1000).toFixed(2), work: marks.filter((m) => m.t >= f.a - 2 && m.t <= f.a + f.d).map((m) => `${m.name}:${m.ms.toFixed(0)}`).join(' ') }))
const growMBs = heap.length > 1 ? +(((Math.max(...heap) - heap[0]) / 1e6) / 15).toFixed(2) : 0
return { growMBs, long, gpu: window.__gpu, res: window.__resScale ?? 1, frames: times.length, fps: +(times.length / 15).toFixed(1), median: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[s.length - 1].toFixed(1), over50: times.filter((t) => t > 50).length, over100: times.filter((t) => t > 100).length }
