// The starship's motion (dev server): the same view of the spine at intervals, to see the dish, radar, wings
// and vents move. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/shipmotion.js shots/mo
for (let i = 0; i < 900; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3000)
const S = await import('/src/experience/world/shipPlace.ts')
const b = window.__rover.sim.current.body
const near = S.SHIP_AT.clone().addScaledVector(S.SHIP_RIGHT, 26).addScaledVector(S.SHIP_UP, 2)
b.setTranslation({ x: near.x, y: near.y, z: near.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(4000)
const at = (r, u, f) => S.SHIP_AT.clone().addScaledVector(S.SHIP_RIGHT, r).addScaledVector(S.SHIP_UP, u).addScaledVector(S.SHIP_FWD, f).toArray()
const C = window.__cam
C.fov(55)
C.set(at(26, 22, 14), at(0, 12, -6))
for (let i = 0; i < 6; i++) { await sleep(2500); await shot('t' + i) }
return 'ok'
