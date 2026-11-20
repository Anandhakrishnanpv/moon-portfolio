// The GPS route guide (systems/route/guide.ts, experience/vfx/WaypointGuide.tsx): with the first three
// missions passed, the rover is put ~70 m from Projects, facing it; the route is planned and drawn on the
// ground and the minimap. Then it drives at turbo and the line's colour gives the speed advice.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/route.js shots/route
for (let i = 0; i < 400; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(250)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(80)
key('keyup', 'Space')
await sleep(5000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { useWaypoint } = await import('/src/systems/interaction/waypoint.ts')
const { guide } = await import('/src/systems/route/guide.ts')
const { chartPoint, frameAt, frameQuaternion, headingAt } = await import('/src/experience/world/planet.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
const W = useWaypoint.getState()
W.reset()
for (const id of ['start', 'about', 'skills']) useWaypoint.getState().reach(id)
await sleep(3000)
const b = window.__rover.sim.current.body
const p = chartPoint(window.__qaX ?? -40, window.__qaZ ?? -20, 1.2)
const f = frameAt(p)
const h = headingAt(f, STATION_POS[3].clone().sub(p))
const q = frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h))
b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
b.setRotation(q, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
b.setAngvel({ x: 0, y: 0, z: 0 }, true)
await sleep(5000)
const out = {
  next: useWaypoint.getState().next,
  goal: guide.goal,
  length: guide.route && Math.round(guide.route.length),
  at: guide.at,
  off: Math.round(guide.off * 10) / 10,
  objective: document.querySelector('.objective__text')?.innerText,
}
await shot('parked')
key('keydown', 'KeyW')
key('keydown', 'ShiftLeft')
for (let k = 0; k < 5; k++) {
  await sleep(900)
  await shot('turbo-' + k)
}
key('keyup', 'KeyW')
key('keyup', 'ShiftLeft')
out.at2 = guide.at
out.off2 = Math.round(guide.off * 10) / 10
return out
