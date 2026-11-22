// The rover in the air (dev server): thrown up, the wheels at full droop on their arms — side shots.
// Usage: QA_SIZE=1400,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/jump.js shots/ju
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3500)
const b = window.__rover.sim.current.body
const p = window.__rover.pose.current
const up = p.frame.up.clone()
b.setLinvel({ x: up.x * 5, y: up.y * 5, z: up.z * 5 }, true)
await sleep(700)
const fwd = p.forward.clone(), right = fwd.clone().cross(p.frame.up)
const at = (a, u, r) => p.position.clone().addScaledVector(fwd, a).addScaledVector(p.frame.up, u).addScaledVector(right, r).toArray()
window.__cam.set(at(0, 0.6, 5), at(0, 0.1, 0))
await sleep(60)
await shot('air-side')
window.__cam.set(at(1.8, 0.0, 3.2), at(0.6, -0.3, 0.9))
await sleep(60)
await shot('air-wheel')
return 'ok'
