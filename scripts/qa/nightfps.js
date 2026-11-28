// Day and night pictured, and frames on autodrive (uncapped with QA_ARGS="--disable-gpu-vsync --disable-frame-rate-limit").
const $ = (s) => document.querySelector(s)
for (let i = 0; i < 900; i++) { if ($('.loader.is-done')) break; await sleep(100) }
await sleep(3500); dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await sleep(1500)
const run = async (ms) => { const t = []; let on = true, l = 0; const f = (n) => { if (l) t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await sleep(ms); on = false; t.sort((a, b) => a - b); return { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(0), p50: +t[t.length >> 1].toFixed(1), p99: +t[(t.length * 0.99) | 0].toFixed(1), worst: t.at(-1) | 0, scale: +(window.__resScale ?? 1).toFixed(2) } }
const k = (c) => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })) }
const out = {}
await shot('day')
k('KeyQ'); await sleep(3000)
out.day = await run(10000)
await shot('day-drive')
k('KeyL'); await sleep(4000)
out.night = await run(10000)
await shot('night-drive')
k('KeyQ'); await sleep(2500); await shot('night')
return out
