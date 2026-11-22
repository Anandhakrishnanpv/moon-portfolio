// The camera under overhangs (dev server): the rover driven at the landed UFO and under the starship's
// belly; the game's own camera, shot as it goes. Usage: node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/under.js shots/un
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(2500)
const THREE = await import('/node_modules/.vite/deps/three.js')
const PL = await import('/src/experience/world/planet.ts')
const SP = await import('/src/experience/world/shipPlace.ts')
window.__alien.land()
await sleep(1500)
const b = window.__rover.sim.current.body
const place = (p, toward) => {
  const up = p.clone().sub(PL.CENTRE).normalize()
  const g = PL.groundPoint(p.clone()).addScaledVector(up, 0.9)
  const fwd = toward.clone().sub(g)
  fwd.addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, fwd.clone().cross(up)))
  b.setTranslation({ x: g.x, y: g.y, z: g.z }, true)
  b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  b.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const log = []
// UFO: from 20 m out, drive at it.
const site = window.__alien.site
const up = site.up
const side = new THREE.Vector3(1, 0, 0).applyQuaternion(site.q)
place(site.ground.clone().addScaledVector(side, 20), site.ground)
await sleep(2500)
key('keydown', 'KeyW')
for (let k = 0; k < 4; k++) {
  await sleep(1300)
  await shot('ufo' + k)
  log.push(['ufo', k, +window.__rover.pose.current.position.distanceTo(site.ground).toFixed(1)])
}
key('keyup', 'KeyW')
// Starship: from beside it, across under its belly.
place(SP.SHIP_AT.clone().addScaledVector(SP.SHIP_RIGHT, 22).addScaledVector(SP.SHIP_FWD, -12), SP.SHIP_AT.clone().addScaledVector(SP.SHIP_FWD, -12))
await sleep(2500)
key('keydown', 'KeyW')
for (let k = 0; k < 4; k++) {
  await sleep(1300)
  await shot('ship' + k)
  log.push(['ship', k, +window.__rover.pose.current.position.distanceTo(SP.SHIP_AT).toFixed(1)])
}
key('keyup', 'KeyW')
return log
