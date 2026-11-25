// A phone underground: the HUD, the machine's button, the map; frames a second (?x=skipstart,mobile,noperf).
const $ = (s) => document.querySelector(s)
for (let i = 0; i < 600; i++) { if ($('.loader.is-done')) break; await sleep(100) }
await sleep(3000); await tap(innerWidth / 2, 150); await sleep(2500)
window.__loadInner()
for (let i = 0; i < 400; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const { plan, hollow } = window.__inner, b = window.__rover.sim.current.body, V3 = window.__rover.pose.current.position.constructor
hollow.setState({ open: plan.GATES.map((g) => g.id) })
const park = async (id, ms) => { const n = window.__nest.nodes.find((x) => x.id === id); const p = new V3(...plan.chartPoint(n.rho, n.th, 1.4)); for (let k = 0; k < ms / 100; k++) { b.setTranslation(p, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); await sleep(100) } }
const run = async (ms) => { const t = []; let on = true, l = 0; const f = (n) => { if (l) t.push(n - l); l = n; on && requestAnimationFrame(f) }; requestAnimationFrame(f); await sleep(ms); on = false; t.sort((a, b) => a - b); return { fps: +(1000 / (t.reduce((a, b) => a + b) / t.length)).toFixed(1), p99: t[(t.length * 0.99) | 0] | 0, worst: t.at(-1) | 0, scale: window.__resScale, calls: window.__gl.info.render.calls, tris: window.__gl.info.render.triangles } }
const out = {}
for (const id of ['hub0', 'forest', 'lake']) { await park(id, 9000); out[id] = await run(4000); await shot(id) }
const r = $('[aria-label="Map"]').getBoundingClientRect(); await tap(r.x + 20, r.y + 20); await sleep(1200); await shot('map'); out.map = !!$('.under-map')
const c = $('.pmap__close')?.getBoundingClientRect(); if (c) await tap(c.x + 20, c.y + 20); await sleep(500); out.closed = !$('.under-map')
return out
