// The destination marker (components/WaypointMarker.tsx) and the guide's lifetime: with a station left
// to visit the marker sits over it (on the screen's edge when it's off screen) and the ground line shows;
// with every station visited, the marker, the ground line and the minimap's route are all gone.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/marker.js shots/mk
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
const { guide, marker } = await import('/src/systems/route/guide.ts')
const { STATIONS } = await import('/src/content/stations.ts')
const { chartPoint, frameAt, frameQuaternion, headingAt } = await import('/src/experience/world/planet.ts')
const { STATION_POS } = await import('/src/experience/stations/stationPlace.ts')
useWaypoint.getState().reset()
for (const id of ['start', 'about', 'skills']) useWaypoint.getState().reach(id)
const b = window.__rover.sim.current.body
const place = (x, z, face) => {
  const p = chartPoint(x, z, 1.2),
    f = frameAt(p)
  const h = headingAt(f, STATION_POS[3].clone().sub(p)) + face
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
  b.setRotation(frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h)), true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  b.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const state = () => {
  const e = document.querySelector('.wpmark')
  return {
    next: useWaypoint.getState().next,
    route: !!guide.route,
    markerOn: e?.classList.contains('is-on'),
    edge: e?.classList.contains('is-edge'),
    label: e?.innerText.replace(/\n/g, ' '),
    objective: document.querySelector('.objective__text')?.innerText.split('\n')[0],
  }
}
const out = {}
place(-40, -20, 0)
await sleep(7000)
out.facing = state()
await shot('facing')
place(-40, -20, Math.PI / 2)
await sleep(4000)
out.side = state()
await shot('side')
for (const s of STATIONS) useWaypoint.getState().reach(s.id)
await sleep(5000)
out.allVisited = { ...state(), markerVisible: marker.visible }
await shot('all-visited')
return out
