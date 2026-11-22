// Grade frames (dev server): the same set of frames for before/after colour work — the start view, the
// mothership, the deep sky, the ground toward and away from the Sun, close up and from above, a station.
// Usage: QA_SIZE=1600,900 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/grade.js shots/grade-before
for (let i = 0; i < 900; i++) {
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
const { frameAt } = await import('/src/experience/world/planet.ts')
const C = window.__cam
const p0 = window.__rover.pose.current.position.clone()
const up = skyFrame.frame.up.clone()
const eye = p0.clone().addScaledVector(up, 2.2)
// The mothership, wide and tele.
const md = window.__mother.pos.clone().normalize().applyQuaternion(skyFrame.q)
const mside = md.clone().cross(up).normalize()
for (const [n, fov, yaw, pitch] of [
  ['mother-wide', 70, 0, -0.18],
  ['mother-tele', 32, 0, 0],
]) {
  C.fov(fov)
  const d = md.clone().addScaledVector(mside, yaw).addScaledVector(up, pitch).normalize()
  C.set(eye.toArray(), eye.clone().addScaledVector(d, 100).toArray())
  await sleep(1500)
  await shot(n)
}
// The deep sky.
const f = skyFrame.frame
const e = skyFrame.earth.clone().addScaledVector(f.up, -skyFrame.earth.dot(f.up)).normalize()
const eAz = Math.atan2(e.dot(f.east), -e.dot(f.south))
const dir = (el, az) => {
  const a = eAz + (az * Math.PI) / 180,
    h = (el * Math.PI) / 180
  return f.east.clone().multiplyScalar(Math.sin(a) * Math.cos(h)).addScaledVector(f.south, -Math.cos(a) * Math.cos(h)).addScaledVector(f.up, Math.sin(h))
}
C.fov(70)
for (const [n, el, az] of [['sky-n1', 34, 75], ['sky-spiral', 44, 20], ['sky-south', 22, 180], ['sky-low', 12, -120]]) {
  C.set(eye.toArray(), eye.clone().add(dir(el, az).multiplyScalar(10)).toArray())
  await sleep(700)
  await shot(n)
}
// The ground: close, away from and toward the Sun, from above.
const fr = frameAt(p0)
const sunFlat = skyFrame.sun.clone().addScaledVector(fr.up, -skyFrame.sun.dot(fr.up)).normalize()
const side = sunFlat.clone().cross(fr.up)
const pt = (a, u, c) => p0.clone().addScaledVector(sunFlat, a).addScaledVector(fr.up, u).addScaledVector(side, c).toArray()
C.set(pt(-2, 1.6, 3), pt(4, -0.3, 6))
await sleep(1500)
await shot('ground-close')
C.set(pt(-4, 2.4, 0), pt(-30, 0, 0))
await sleep(1500)
await shot('away-sun')
C.set(pt(4, 2.0, 0), pt(40, 4, 0))
await sleep(1500)
await shot('toward-sun')
C.set(pt(-20, 28, -10), pt(15, 0, 5))
await sleep(2500)
await shot('aerial')
// The rover, three-quarter, sun-lit side.
C.set(pt(-6, 2.2, 4), pt(0, 0.6, 0))
await sleep(1500)
await shot('rover')
// A station.
const { stationLocal } = await import('/src/experience/stations/stationPlace.ts')
const b = window.__rover.sim.current.body
const sp = stationLocal(1, -4, 1.5, 7)
b.setTranslation({ x: sp.x, y: sp.y, z: sp.z }, true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(2000)
C.set(stationLocal(1, 1, 3.2, 14).toArray(), stationLocal(1, -10, 2, 5).toArray())
await sleep(1500)
await shot('station')
return 'ok'
