// The driver at the rover's controls (dev server): close views of the hands on the hand controller,
// straight, and steering hard left and right. Usage: QA_SIZE=1200,800 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/cockpit.js shots/ck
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
await sleep(3500)
const R = window.__rover
const p = R.pose.current
const C = window.__cam
const shoot = async (n) => {
  const fwd = p.forward.clone(),
    up = p.frame.up.clone(),
    right = fwd.clone().cross(up)
  const at = (a, u, r) => p.position.clone().addScaledVector(fwd, a).addScaledVector(up, u).addScaledVector(right, r).toArray()
  C.set(at(0.25, 1.75, -1.9), at(0.35, 1.5, 0))
  await sleep(120)
  await shot(n + '-side')
  C.set(at(1.9, 2.05, 0.4), at(0.2, 1.5, 0))
  await sleep(120)
  await shot(n + '-front')
}
await shoot('straight')
for (const [n, code] of [
  ['left', 'KeyA'],
  ['right', 'KeyD'],
]) {
  key('keydown', code)
  await sleep(1500)
  await shoot(n)
  key('keyup', code)
  await sleep(1000)
}
return 'ok'
