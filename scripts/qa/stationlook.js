// A station's instrument package (stations/stationModel.ts) close up: a three-quarter view, the other
// side, and low beside the RTG. Station index from window.__qaStation (default 2, Skills).
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5210/?x=skipstart" scripts/qa/stationlook.js shots/st
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(4000)
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const idx = window.__qaStation ?? 2
const b = window.__rover.sim.current.body
const q = stationLocal(idx, -6, 1.2, 5)
b.setTranslation({ x: q.x, y: q.y, z: q.z }, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(3500)
const C = window.__cam
const views = {
  threeQuarter: [stationLocal(idx, 3.2, 1.8, 3.4), stationLocal(idx, 0, 0.7, 0)],
  otherSide: [stationLocal(idx, -2.6, 1.5, -3.6), stationLocal(idx, 0, 0.6, -0.4)],
  rtgLow: [stationLocal(idx, -2.6, 0.55, -1.6), stationLocal(idx, -1.0, 0.35, -0.5)],
}
for (const [name, [c, t]] of Object.entries(views)) {
  C.set(c.toArray(), t.toArray(), true)
  await sleep(1500)
  await shot(name)
}
return 'ok'
