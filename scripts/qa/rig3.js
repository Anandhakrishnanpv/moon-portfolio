// Rig check: dish locked on Earth, the camera mast, and the suspension arms while driving over bumps.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 240; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
key('Space', true); key('Space', false)
const R = window.__rover, C = window.__cam
const at = (l) => { const p = R.pose.current.position, h = R.pose.current.heading; return [p.x + l[0] * Math.cos(h) + l[2] * Math.sin(h), p.y + l[1], p.z - l[0] * Math.sin(h) + l[2] * Math.cos(h)] }
await sleep(9000)
C.set(at([-2.6, 1.9, 2.2]), at([-0.55, 1.15, 0])); await sleep(500); await shot('dish')
C.set(at([2.2, 1.4, 1.8]), at([0.7, 0.95, 0])); await sleep(500); await shot('mast')
C.set(at([1.6, 0.45, 2.3]), at([0.9, 0.25, 0.4])); await sleep(500); await shot('wheel-rest')
key('KeyW', true); key('ShiftLeft', true)
await sleep(2500); await shot('wheel-drive-1')
await sleep(700); await shot('wheel-drive-2')
await sleep(700); await shot('wheel-drive-3')
const arms = R.rig.arms.map((a) => a && +(a.pivot.quaternion.w).toFixed(4))
return { errs, dish: R.animator.dish.mode, arms }
