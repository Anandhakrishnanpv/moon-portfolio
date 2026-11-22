// The starship at the Skills station (dev server): from the station, three-quarter, under the nose, the
// engines, the ramp. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/ship.js shots/sh
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3000)
const S = await import('/src/experience/world/shipPlace.ts')
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const b = window.__rover.sim.current.body
// The rover near the ship (the sky, sun and shadows follow it).
const near = S.SHIP_AT.clone().addScaledVector(S.SHIP_RIGHT, 26).addScaledVector(S.SHIP_UP, 2)
b.setTranslation({ x: near.x, y: near.y, z: near.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(5000)
const at = (r, u, f) => S.SHIP_AT.clone().addScaledVector(S.SHIP_RIGHT, r).addScaledVector(S.SHIP_UP, u).addScaledVector(S.SHIP_FWD, f).toArray()
const C = window.__cam
C.fov(62)
for (const [n, eye, tgt] of [
  ['station', stationLocal(2, 0, 2.2, 0).toArray(), at(0, 9, 0)],
  ['tq', at(42, 9, 46), at(0, 8, 0)],
  ['side', at(55, 6, 0), at(0, 8, 0)],
  ['engines', at(18, 7, -55), at(0, 8, -25)],
  ['ramp', at(24, 2.2, 8), at(8, 4, 2)],
  ['nose', at(-10, 3, 44), at(0, 9, 22)],
  ['port', at(-40, 7, 6), at(0, 7, 0)],
  ['low', at(16, -1.5, 30), at(4, 4, 14)],
  ['top', at(18, 28, -4), at(0, 10, -4)],
]) {
  C.set(eye, tgt)
  await sleep(1200)
  await shot(n)
}
return 'ok'
