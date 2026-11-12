// GPU cost from the same viewpoints as world.js (ground close-up, the plain both ways, the sky, a rock
// and a boulder close up), for before/after comparisons of rendering changes.
// Usage: QA_SIZE=1920,1080 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5210/?x=skipstart,fixres" scripts/qa/perf.js x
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
// GPU time per frame (ms, the renderer's own timer queries; needs ?x=fixres to hold the resolution, and
// QA_ARGS="--enable-privileged-webgl-extensions" for the timer extension) and the frame rate, at each view.
const { gpuFrameMs } = await import('/src/utils/gpuTimer.ts')
const out = {}
for (const [name, [c, t]] of Object.entries(views)) {
  C.set(c, t, true)
  await sleep(4000)
  const g = []
  for (let k = 0; k < 10; k++) { g.push(gpuFrameMs()); await sleep(200) }
  out[name] = { gpu: Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 100) / 100, fps: await fps() }
}
out.triangles = window.__gl?.info?.render?.triangles
return out
