// A tour (dev server): each station's mission site (experience/stations/Sites.tsx), then the ground close
// up, a rock field, a crater, the horizon against the sky and the Sun. Shots for look development.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/sites.js shots/st
let loaded = false
for (let i = 0; i < 600; i++) {
  if ((loaded = !!document.querySelector('.loader.is-done'))) break
  await sleep(100)
}
if (!loaded) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(5000)
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const { frameAt } = await import('/src/experience/world/planet.ts')
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const C = window.__cam
const b = window.__rover.sim.current.body
const at = { 1: [-10, 5], 2: [-8, -6], 3: [9, 6], 4: [-9, -4], 5: [9, -5], 6: [-9, 6], 7: [8, -7] }
const names = ['', 'habitat', 'science', 'workshop', 'drill', 'observatory', 'comms', 'beacon']
for (let i = 1; i <= 7; i++) {
  const [x, z] = at[i]
  // The rover parked by the station (so the ground around streams in and rocks scatter), the camera off the
  // site's corner, looking at it.
  const p = stationLocal(i, x * 0.4, 1.5, z * 0.4 + 9)
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(1800)
  const cam = stationLocal(i, x + 11, 3.2, z + 9)
  const tgt = stationLocal(i, x, 2, z)
  C.set(cam.toArray(), tgt.toArray())
  await sleep(1400)
  await shot(`${i}-${names[i]}`)
}
// Ground, rocks, crater, horizon, Sun: from the last station's area.
const p = window.__rover.pose.current.position.clone()
const f = frameAt(p)
const sunFlat = skyFrame.sun.clone().addScaledVector(f.up, -skyFrame.sun.dot(f.up)).normalize()
const side = sunFlat.clone().cross(f.up)
const pt = (a, u, c) => p.clone().addScaledVector(sunFlat, a).addScaledVector(f.up, u).addScaledVector(side, c).toArray()
C.set(pt(-2, 1.6, 3), pt(4, -0.3, 6))
await sleep(1500)
await shot('ground-close')
C.set(pt(-4, 2.4, 0), pt(-30, 0, 0))
await sleep(1500)
await shot('away-from-sun')
C.set(pt(4, 2.0, 0), pt(40, 4, 0))
await sleep(1500)
await shot('toward-sun')
C.set(pt(0, 1.4, 0), pt(0, 1.2, 30))
await sleep(1500)
await shot('horizon')
// From above: the ray systems of fresh craters.
C.set(pt(-20, 28, -10), pt(15, 0, 5))
await sleep(2500)
await shot('aerial')
return 'ok'
