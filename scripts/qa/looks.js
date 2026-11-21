// Look-development views (dev server): driving view at speed, the ground close up beside the rover, the
// rover close up (front three-quarter, sunlit side), and a wide view toward the horizon. For before/after
// comparisons of textures, lighting and the rover's materials.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/looks.js shots/lk
let loaded = false
for (let i = 0; i < 600; i++) {
  if ((loaded = !!document.querySelector('.loader.is-done'))) break
  await sleep(100)
}
if (!loaded) return 'stalled' // (the dev server's first-load stall: run again)
await sleep(2500)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(6000)
key('keydown', 'KeyW')
await sleep(4000)
await shot('drive')
key('keyup', 'KeyW')
key('keydown', 'Space')
await sleep(2500)
key('keyup', 'Space')
const { frameAt } = await import('/src/experience/world/planet.ts')
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const C = window.__cam
const p = window.__rover.pose.current.position.clone(),
  f = frameAt(p)
const fwd = window.__rover.pose.current.forward.clone()
const right = fwd.clone().cross(f.up)
const sunFlat = skyFrame.sun.clone().addScaledVector(f.up, -skyFrame.sun.dot(f.up)).normalize()
const at = (a, b, c) => p.clone().addScaledVector(fwd, a).addScaledVector(f.up, b).addScaledVector(right, c).toArray()
C.set(at(-1.5, 1.3, 2.8), at(1.5, -0.2, 3.5))
await sleep(1500)
await shot('ground')
C.set(at(3.6, 1.2, 2.6), at(0, 0.7, 0))
await sleep(1500)
await shot('rover')
C.set(p.clone().addScaledVector(sunFlat, 4).addScaledVector(f.up, 1.4).addScaledVector(right, 2).toArray(), at(0, 0.7, 0))
await sleep(1500)
await shot('rover-sunlit')
C.set(at(0, 2.4, 0), p.clone().addScaledVector(sunFlat, -60).addScaledVector(f.up, 2).toArray())
await sleep(1500)
await shot('wide')
return 'ok'
