// Phase 6: the rover drives past a fixed camera (turbo), brakes, then turns; screenshots of the dust.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 120; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(500) }
await sleep(1500)
const R = window.__rover, C = window.__cam
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const at = (l) => { const p = R.pose.current.position, h = R.pose.current.heading; return [p.x + l[0] * Math.cos(h) + l[2] * Math.sin(h), p.y + l[1], p.z - l[0] * Math.sin(h) + l[2] * Math.cos(h)] }
// A camera 9 m to the rover's right, 14 m ahead of it, watching it come by.
C.set(at([16, 1.3, 6]), at([10, 0.8, 0]), true)
key('KeyW', true); key('ShiftLeft', true)
await sleep(3800); await shot('pass')
await sleep(1200); await shot('pass-2')
key('ShiftLeft', false); key('KeyW', false); key('Space', true)
C.set(at([6, 1.2, 5]), at([0, 0.6, 0]), true)
await sleep(700); await shot('brake')
await sleep(3000); key('Space', false)
C.set(at([-7, 2.2, -5]), at([0, 0.6, 0]))
key('KeyW', true); await sleep(2500); key('KeyD', true); await sleep(1800); await shot('turn'); key('KeyD', false); key('KeyW', false)
await sleep(1500); await shot('settled')
return { errs }
