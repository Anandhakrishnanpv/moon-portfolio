// The base's sites (dev server): each site from two angles, close enough to judge the hardware; with the
// rover parked beside it (the sky and shadows follow the rover). Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/base.js shots/bs
for (let i = 0; i < 1200; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) { const R = await import('/src/stores/reveal.ts'); const W = await import('/src/stores/world.ts'); const r = R.useReveal.getState(); return ['stalled', r.started, r.compiled, W.useWorld.getState().terrainProgress, document.querySelector('.loader')?.textContent?.slice(-20)] }
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const { STATIONS } = await import('/src/content/stations.ts')
const { SITES } = await import('/src/experience/stations/Sites.tsx')
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const b = window.__rover.sim.current.body
const C = window.__cam
for (let i = 0; i < STATIONS.length; i++) {
  const s = SITES[STATIONS[i].id]
  if (!s) continue
  const [x, z] = s.at
  const park = stationLocal(i, x * 0.3, 1.2, z * 0.3)
  b.setTranslation({ x: park.x, y: park.y, z: park.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(3500)
  C.set(stationLocal(i, x + 9, 5, z + 9).toArray(), stationLocal(i, x, 1.8, z).toArray()); await sleep(900); await shot(STATIONS[i].id + '-a')
  C.set(stationLocal(i, x - 8, 3.2, z - 7).toArray(), stationLocal(i, x, 2, z).toArray()); await sleep(900); await shot(STATIONS[i].id + '-b')
}
C.release()
return 'ok'
