// The rover's wheels on their arms (dev server): at rest, then thrown up (full droop), from behind and
// below, as the owner saw a wheel hanging off. Usage: QA_SIZE=1200,800 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/wheels.js shots/wh
for (let i = 0; i < 1800; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(3500)
const R = window.__rover
const b = R.sim.current.body
const p = R.pose.current
const fwd = p.forward.clone(), up = p.frame.up.clone(), right = fwd.clone().cross(up)
const at = (a, u, r) => p.position.clone().addScaledVector(fwd, a).addScaledVector(up, u).addScaledVector(right, r).toArray()
const C = window.__cam
C.set(at(-4.2, 2.6, 1.2), at(-0.4, 0.4, 0)); await sleep(400); await shot('rest-back')
C.set(at(0, 0.5, 4.5), at(0, 0.4, 0)); await sleep(300); await shot('rest-side')
b.setLinvel({ x: up.x * 5, y: up.y * 5, z: up.z * 5 }, true)
await sleep(700)
const at2 = (a, u, r) => p.position.clone().addScaledVector(fwd, a).addScaledVector(up, u).addScaledVector(right, r).toArray()
C.set(at2(-4.2, 2.6, 1.2), at2(-0.4, 0.2, 0)); await sleep(60); await shot('air-back')
C.set(at2(0, 0.4, 4.5), at2(0, 0.2, 0)); await sleep(60); await shot('air-side')
const rig = R.rig
return rig.wheels.map((w, i) => [i, w.pivot.position.toArray().map((v) => +v.toFixed(3)), rig.arms[i] ? +rig.arms[i].lever.toFixed(3) : null, w.base.toArray().map((v) => +v.toFixed(3))])
