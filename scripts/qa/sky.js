// The sky (dev server): views up and round from the landing site, toward the deep-sky objects, the P and
// the Milky Way. Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/sky.js shots/sk
for (let i = 0; i < 600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(6000)
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const THREE = await import('/node_modules/.vite/deps/three.js')
const p = window.__rover.pose.current
const f = skyFrame.frame
const e = skyFrame.earth.clone().addScaledVector(f.up, -skyFrame.earth.dot(f.up)).normalize()
const eAz = Math.atan2(e.dot(f.east), -e.dot(f.south))
const dir = (el, az) => {
  const a = eAz + (az * Math.PI) / 180, h = (el * Math.PI) / 180
  return f.east.clone().multiplyScalar(Math.sin(a) * Math.cos(h)).addScaledVector(f.south, -Math.cos(a) * Math.cos(h)).addScaledVector(f.up, Math.sin(h))
}
const eye = p.position.clone().addScaledVector(f.up, 2.2)
window.__cam.fov(70)
for (const [n, el, az] of [['p', 28, -26], ['n1', 34, 75], ['spiral', 44, 20], ['pillars', 18, 120], ['dark', 62, -150], ['up', 80, 0], ['south', 30, 180]]) {
  window.__cam.set(eye.toArray(), eye.clone().add(dir(el, az).multiplyScalar(10)).toArray())
  await sleep(500)
  await shot(n)
}
return 'ok'
