// The mothership in the sky (dev server): the default view at the start, then views aimed at it from the
// ground. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/mother.js shots/ms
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
await sleep(6000)
await shot('start')
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const b = window.__rover.sim.current.body
const p = b.translation()
const up = skyFrame.frame.up.clone()
const dir = window.__mother.pos.clone().normalize().applyQuaternion(skyFrame.q)
const C = window.__cam
const eye = up.clone().multiplyScalar(2.2).add({ x: p.x, y: p.y, z: p.z })
const side = dir.clone().cross(up).normalize()
for (const [n, fov, yaw, pitch] of [
  ['wide', 70, 0, -0.18],
  ['tele', 32, 0, 0],
  ['close', 14, 0.03, 0.02],
  ['earth', 62, 0.45, -0.05],
]) {
  C.fov(fov)
  const d = dir.clone().addScaledVector(side, yaw).addScaledVector(up, pitch).normalize()
  const e = eye
  C.set(e.toArray(), e.clone().addScaledVector(d, 100).toArray())
  await sleep(1500)
  await shot(n)
}
await sleep(6000)
await shot('close2')
return 'ok'
