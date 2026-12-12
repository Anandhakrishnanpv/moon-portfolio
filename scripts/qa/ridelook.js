// Close views of the Perseverance-class ride (key 2): front three-quarter, side, rear, parked on uneven ground.
// Usage: QA_HIGHGPU=1 node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/ridelook.js ridelook
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(4000)
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
key('Digit2', true)
key('Digit2', false)
await sleep(1500)
// out onto the plain, then parked
key('KeyW', true)
await sleep(6000)
key('KeyW', false)
key('Space', true)
await sleep(3000)
key('Space', false)
await sleep(1000)
const R = window.__rover,
  C = window.__cam
const P = R.pose.current
const up = P.frame.up,
  f = P.forward
const r = [f.y * up.z - f.z * up.y, f.z * up.x - f.x * up.z, f.x * up.y - f.y * up.x] // forward × up: right
const at = (a, b, c) => [P.position.x + f.x * a + up.x * b + r[0] * c, P.position.y + f.y * a + up.y * b + r[1] * c, P.position.z + f.z * a + up.z * b + r[2] * c]
const views = {
  front: [at(4.2, 1.6, 2.6), at(0, 0.8, 0)],
  side: [at(0.2, 0.9, 5.2), at(0, 0.7, 0)],
  rear: [at(-4.5, 2.2, -2), at(0, 0.8, 0)],
  wheels: [at(1.6, 0.5, 2.6), at(0.4, 0.3, 0.4)],
}
for (const [name, [p, t]] of Object.entries(views)) {
  C.set(p, t, true)
  await sleep(700)
  await shot(name)
}
C.release()
return { speed: P.speed }
