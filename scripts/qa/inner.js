// The Hollow Moon (dev server): the door in the research hall's end wall, the Throat (corridor, shaft, the
// reveal where the road leaves the rock), the Void, the plaza and the inner world's roads. The rover is set
// on the road at points along the Throat (held while the physics ground catches up), driven a little, and
// shot from the game's camera; then a few free-camera views. Reports the zone and the lighting.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/inner.js shots/in
for (let i = 0; i < 1200; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const P0 = window.__rover.pose.current
const V3 = P0.position.constructor
const pv = window.__rover.rig?.wheels?.[0]?.pivot
const Q = pv.quaternion.constructor, M4 = pv.matrix.constructor
window.__loadInner?.()
for (let i = 0; i < 600; i++) { if (window.__inner?.ready?.()) break; await sleep(100) }
const I = window.__inner
const T = I.throat
const b = window.__rover.sim.current.body
const PL = { CENTRE: new V3(0, -I.plan.R_SURF, 0) }
const { cinema } = I
const HR = 20
// A point on the road at path distance s (m from the landing's start), and the way along.
const onRoad = (s, lift = 1.0) => {
  const r = T.radiusAt(s), phi = T.phiAt(s)
  const p = I.axial(phi, HR, r + lift, new V3())
  const p2 = I.axial(T.phiAt(s + 1), HR, T.radiusAt(s + 1) + lift, new V3())
  return { p, fwd: p2.sub(p).normalize() }
}
const hold = async (p, fwd, ms = 2500) => {
  const up = p.clone().sub(PL.CENTRE).normalize()
  const f = fwd.clone().addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new Q().setFromRotationMatrix(new M4().makeBasis(f, up, f.clone().cross(up)))
  for (let k = 0; k < ms / 100; k++) {
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
    await sleep(100)
  }
}
const log = []
const state = (name) => {
  const t = b.translation()
  const P = new V3(t.x, t.y, t.z)
  const z = I.zone(P)
  log.push([name, 'r', +P.distanceTo(PL.CENTRE).toFixed(1), 'inside', +z.inside.toFixed(2), 'open', +z.open.toFixed(2), 'cave', +cinema.cave.toFixed(2), 'innerOpen', +cinema.innerOpen.toFixed(2)])
}
// 1. In the hall, facing the door.
{
  const s0 = onRoad(0)
  const door = I.axial(Math.PI, 36 * T.r0 / 191 + 6, T.r0 + 1.0, new V3())
  await hold(door, s0.p.clone().sub(door), 2500)
  await sleep(1500); state('hall'); await shot('1-door')
}
// 2. Through the door, down the corridor onto the landing: driven.
key('keydown', 'KeyW'); await sleep(2600); key('keyup', 'KeyW'); await sleep(800)
state('corridor'); await shot('2-corridor')
// 3. In the shaft, part way down (on the ledge).
{
  const o = onRoad(T.sVoid * 0.55)
  await hold(o.p, o.fwd, 4000); await sleep(3500); state('shaft'); await shot('3-shaft')
}
// 4. The reveal: just past where the road leaves the rock, looking out over the Void.
{
  const o = onRoad(T.sVoid + 14)
  await hold(o.p, o.fwd); await sleep(1800); state('reveal'); await shot('4-reveal')
  key('keydown', 'KeyW'); await sleep(3000); key('keyup', 'KeyW'); await sleep(600)
  state('reveal-driven'); await shot('5-bridge')
}
// 5. Near the bottom, then on the plaza.
{
  const o = onRoad(T.L - 30)
  await hold(o.p, o.fwd); await sleep(1500)
  key('keydown', 'KeyW'); await sleep(5000); key('keyup', 'KeyW'); await sleep(1500)
  state('plaza'); await shot('6-plaza')
}
// 6. Free camera: the Throat seen from the plaza, and the city from above.
const W = window.__cam
{
  const foot = I.axial(Math.PI * 0.25, 60, 110 + 3, new V3())
  const look = I.axial(0, 0, 135, new V3())
  W.set(foot.toArray(), look.toArray()); await sleep(1500); await shot('7-pillar')
  const high = I.axial(Math.PI, 30, 150, new V3())
  const at = I.axial(0, 120, 110, new V3())
  W.set(high.toArray(), at.toArray()); await sleep(1500); await shot('8-city')
  W.release()
}
return log
