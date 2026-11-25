// Where a phone's processor goes: 12 s of autodrive sampled (with QA_SLOW), then the frame rate. Use noperf.
for (let i = 0; i < 900; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(150) }
await sleep(4000); await tap(innerWidth / 2, innerHeight / 2)
for (let i = 0; i < 100; i++) { if (document.querySelector('.touch__pad')) break; await sleep(200) }
await sleep(8000)
const b = document.querySelector('.touch__btn--auto').getBoundingClientRect(); await tap(b.x + 20, b.y + 20); await sleep(2500)
const t = []; let on = true, l = 0; const f = (n) => { if (l) t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await sleep(9000); on = false
t.sort((a, b) => a - b); const r = { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p50: t[t.length >> 1], p99: +t[(t.length * 0.99) | 0].toFixed(1), worst: t.at(-1), scale: window.__resScale }
if (location.search.includes('prof')) { await profile('start'); await sleep(8000); await profile('stop') }
return r
