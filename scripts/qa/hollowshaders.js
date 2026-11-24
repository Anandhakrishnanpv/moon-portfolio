// The inner world's shaders (compiled build with hooks): how many programs it adds, and what each root costs to
// draw the first time (ms), `?wait=` seconds after its build. Usage: node scripts/qa.mjs "http://localhost:5215/?x=skipstart&wait=20" scripts/qa/hollowshaders.js shots/hs
for (let i = 0; i < 1500; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
window.__loadInner()
const ft = []; let lastT = performance.now(), run = true
const tick = () => { const n = performance.now(); ft.push(Math.round(n - lastT)); lastT = n; if (run) requestAnimationFrame(tick) }
requestAnimationFrame(tick)
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const build = ft.filter((x) => x > 60).sort((a, b) => b - a).slice(0, 12)
const I = window.__inner
const before = I.gl.info.programs.length
const wait = +(new URLSearchParams(location.search).get('wait') || 15)
ft.length = 0
await sleep(wait * 1000)
run = false
const idle = ft.filter((x) => x > 60).sort((a, b) => b - a).slice(0, 8)
const names = {}
for (const p of I.gl.info.programs) { const k = (p.name || p.type) + ':' + (p.cacheKey || '').split(',')[0].slice(0, 24); names[k] = (names[k] || 0) + 1 }
return { before, build, idle, warm: I.warm ?? null, top: Object.entries(names).sort((a, b) => b[1] - a[1]).slice(0, 14) }
