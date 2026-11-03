// Phase 6: drive an S-curve, stop, and look back along the tracks.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 120; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(500) }
await sleep(1500)
const R = window.__rover, C = window.__cam
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const at = (l) => { const p = R.pose.current.position, h = R.pose.current.heading; return [p.x + l[0] * Math.cos(h) + l[2] * Math.sin(h), p.y + l[1], p.z - l[0] * Math.sin(h) + l[2] * Math.cos(h)] }
key('KeyW', true); await sleep(2500)
key('KeyA', true); await sleep(1800); key('KeyA', false)
key('KeyD', true); await sleep(1800); key('KeyD', false)
await sleep(1200); key('KeyW', false); key('Space', true); await sleep(3500); key('Space', false)
C.set(at([-1.5, 1.6, 1.2]), at([-9, 0, 0]), true); await sleep(500); await shot('back')
C.set(at([-3, 0.7, 0.6]), at([-5, 0, 0.3]), true); await sleep(500); await shot('close')
C.set(at([-1, 6, 0]), at([-8, 0, 0]), true); await sleep(500); await shot('above')
return { errs }
