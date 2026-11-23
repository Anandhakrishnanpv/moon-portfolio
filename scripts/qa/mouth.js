// The cave's mouth up close (dev server): from the crater floor, from the approach, from above; and a
// ray down the passage's centre line for anything solid across the entrance.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5225/?x=skipstart" scripts/qa/mouth.js shots/mo
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const THREE = await import('/node_modules/.vite/deps/three.js')
const C = await import('/src/experience/world/cavePlace.ts')
const PL = await import('/src/experience/world/planet.ts')
const Q = await import('/src/experience/physics/physicsQuery.tsx')
const b = window.__rover.sim.current.body
const local = (e, s, lift = 0.9) => { const d = new THREE.Vector3(...C.dirOfLocal(e, s)); return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift) }
const p = local(3, 0, 2)
b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(5000)
const W = window.__cam
W.set(local(0, -6, 2.5).toArray(), local(0, -19, 1.5).toArray()); await sleep(1500); await shot('approach')
W.set(local(6, -10, 7).toArray(), local(0, -19, 1).toArray()); await sleep(1500); await shot('side')
W.set(local(0, -12, 16).toArray(), local(0, -20, 0).toArray()); await sleep(1500); await shot('above')
// What's solid along the passage's line, 1.5 m over its floor, from the approach in.
const hits = []
for (const [e0, s0, e1, s1] of [[0, -10, 0, -22], [0, -14, -1, -26]]) {
  const a = local(e0, s0, 1.5), z = local(e1, s1, 1.5)
  const h = Q.firstHit(a, z, false)
  hits.push(h ? +h.toi.toFixed(2) : null)
}
const g = []
for (let s = -12; s >= -24; s -= 1) { const d = C.dirOfLocal(0.2, s); const v = new THREE.Vector3(...d); g.push([s, +(PL.groundPoint(PL.CENTRE.clone().addScaledVector(v, PL.PLANET_R)).distanceTo(PL.CENTRE) - PL.PLANET_R).toFixed(2)]) }
return { hits, ground: g }
