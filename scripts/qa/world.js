// The world's look from fixed viewpoints around the start (ground close-up, the plain to the horizon both
// ways, the sky overhead), with the frame rate held at each. For before/after comparisons of the
// surface, sky and lighting.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5210/?x=skipstart" scripts/qa/world.js shots/world
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(6000)
const { frameAt } = await import('/src/experience/world/planet.ts')
const R = window.__rover, C = window.__cam
const p = R.pose.current.position.clone()
const f = frameAt(p)
const at = (e, u, s) => p.clone().addScaledVector(f.east, e).addScaledVector(f.up, u).addScaledVector(f.south, s).toArray()
const fps = async () => { let n = 0, t0 = performance.now(); await new Promise((r) => { const k = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(k) : r() }; requestAnimationFrame(k) }); return Math.round((n / (performance.now() - t0)) * 10000) / 10 }
const views = {
  ground: [at(5, 1.1, 3), at(10, -0.2, 7)],
  plainE: [at(-4, 3.5, 0), at(80, 1, -10)],
  plainW: [at(4, 3.5, 2), at(-80, 2, 30)],
  sky: [at(0, 2, 0), at(-20, 34, 25)],
  sky2: [at(0, 2, 0), at(30, 20, -30)],
}
// A close look at the biggest cobble and the nearest boulder near the start (rockScatter.ts).
const { scatter } = await import('/src/experience/terrain/rockScatter.ts')
const rocks = scatter(p).flat().filter((r) => Math.hypot(r.x - p.x, r.y - p.y, r.z - p.z) < 40)
for (const [name, pick] of [['rock', (r) => r.d < 0.7], ['boulder', (r) => r.d >= 0.7]]) {
  const r = rocks.filter(pick).sort((a, b) => b.d - a.d)[0]
  if (!r) continue
  const c = new p.constructor(r.x, r.y, r.z)
  const fr = frameAt(c)
  const k = Math.max(1.2, r.d * 2.2)
  views[name] = [c.clone().addScaledVector(fr.east, k).addScaledVector(fr.south, k * 0.6).addScaledVector(fr.up, k * 0.45).toArray(), c.clone().addScaledVector(fr.up, r.d * 0.2).toArray()]
}
const out = {}
for (const [name, [c, t]] of Object.entries(views)) {
  C.set(c, t, true)
  await sleep(1500)
  out[name] = await fps()
  await shot(name)
}
return out
