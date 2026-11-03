// Phase 5 rig check in the app: the dish acquiring Earth, the mast scanning, the hands with the steering.
const errs = []
addEventListener('error', (e) => errs.push(String(e.message)))
for (let i = 0; i < 120; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(500) }
const R = window.__rover, C = window.__cam
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
const deg = Math.PI / 180, e = 33 * deg, a = 307.1 * deg
const earth = [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]
// Camera at a rover-frame offset (x forward, y up, z right), looking at another.
const at = (l) => { const p = R.pose.current.position, h = R.pose.current.heading; return [p.x + l[0] * Math.cos(h) + l[2] * Math.sin(h), p.y + l[1], p.z - l[0] * Math.sin(h) + l[2] * Math.cos(h)] }
const view = (from, to) => C.set(at(from), at(to))
const dishError = () => {
  const d = R.rig.dish, b = d.boresight.clone().applyQuaternion(d.pivot.getWorldQuaternion(d.pivot.quaternion.clone()))
  return +(Math.acos(Math.min(1, b.x * earth[0] + b.y * earth[1] + b.z * earth[2])) / deg).toFixed(2)
}
const log = []
for (let i = 0; i < 16; i++) { await sleep(1000); log.push(`${R.animator.dish.mode} ${dishError()}°`) }
view([-2.2, 2.2, -2.6], [-0.5, 1.3, 0]); await sleep(400); await shot('dish-locked')
const mast = []
view([2.6, 1.6, 1.6], [0.7, 1.0, 0])
for (let i = 0; i < 3; i++) { await sleep(1500); await shot('mast-' + i); mast.push({ pan: +R.rig.mast.pan.rotation.y.toFixed(2), tilt: +R.rig.mast.tilt.rotation.z.toFixed(2), studying: R.animator.mast.studying }) }
view([1.0, 1.6, 0.05], [0.1, 0.65, 0])
key('KeyA', true); await sleep(1500); await shot('hands-left'); const left = R.rig.hands.left.rotation.toArray().slice(0, 3).map((v) => +v.toFixed(3)); key('KeyA', false)
key('KeyD', true); await sleep(1500); await shot('hands-right'); const right = R.rig.hands.left.rotation.toArray().slice(0, 3).map((v) => +v.toFixed(3)); key('KeyD', false)
key('KeyW', true); await sleep(2500); const driving = R.animator.dish.mode; key('KeyW', false)
return { errs, log, mast, left, right, dishWhileDriving: driving, boresight: R.rig.dish.boresight.toArray().map((v) => +v.toFixed(3)) }
