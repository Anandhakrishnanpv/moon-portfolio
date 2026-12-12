// The living sky (sky/wanderingP.ts, the violet nebulae in sky/deepSky.ts, the fleet in sky/fleet.ts): the start
// view, the P whole, the P scattered a minute later, the nebulae, and the fleet round the mothership.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5231/?x=skipstart,noperf" scripts/qa/skylife.js shots/sky
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
const t0 = performance.now()
await sleep(5000)
await shot('start')
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const { EARTH_DIR, skyDir } = await import('/src/experience/world/constants.ts')
const b = window.__rover.sim.current.body
const p = b.translation()
const up = skyFrame.frame.up.clone()
const eye = up.clone().multiplyScalar(2.2).add({ x: p.x, y: p.y, z: p.z })
const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
const C = window.__cam
const look = async (el, daz, fov, name, wait = 1500) => {
  const d = skyDir((el * Math.PI) / 180, earthAz + (daz * Math.PI) / 180).applyQuaternion(skyFrame.q)
  C.fov(fov)
  C.set(eye.toArray(), eye.clone().addScaledVector(d, 100).toArray(), true)
  await sleep(wait)
  if (name) await shot(name)
}
await look(28, -30, 60, 'p-whole')
for (const [el, daz, n] of [[48, -125, 'v1'], [24, 100, 'v2'], [62, -20, 'v3'], [50, 118, 'v4'], [48, 25, 'v5']]) await look(el, daz, 75, 'nebula-' + n)
await look(27, -52, 40, 'fleet-tele')
await look(30, -50, 75, 'fleet-wide')
// A minute in: the P's stars scattered across the sky.
while (performance.now() - t0 < 75000) await sleep(500)
await look(30, -35, 90, 'p-scattered')
await sleep(3000)
await shot('fleet-later')
return 'ok'
