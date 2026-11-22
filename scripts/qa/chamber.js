// The cave's chamber (dev server): the evidence before anything has landed (hologram, mural, probe, the
// glyphs), then the creature once the ship is down. Usage:
// QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5215/?x=skipstart" scripts/qa/chamber.js shots/ch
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
await sleep(3000)
try {
  const R = window.__rover,
    P0 = R.pose.current
  const V3 = P0.position.constructor,
    Q = R.rig.wheels[0].pivot.quaternion.constructor,
    M4 = R.rig.wheels[0].pivot.matrix.constructor
  const C = await import('/src/experience/world/cavePlace.ts')
  const PL = await import('/src/experience/world/planet.ts')
  const b = R.sim.current.body
  const local = (e, s, lift = 0.9) => {
    const d = new V3(...C.dirOfLocal(e, s))
    return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift)
  }
  const place = (e, s, e2, s2) => {
    const p = local(e, s),
      up = p.clone().sub(PL.CENTRE).normalize()
    const fwd = local(e2, s2).sub(p)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    const q = new Q().setFromRotationMatrix(new M4().makeBasis(fwd, up, fwd.clone().cross(up)))
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
    b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true)
    b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  const T = C.TUBE,
    W = window.__cam
  const ev = window.__cave.built.evidence
  // In the chamber's mouth, looking in (the lamp on).
  place(T[4][0], T[4][1], T[5][0], T[5][1])
  await sleep(5000)
  await shot('in')
  const up = ev.chamber.up
  const at = (p, u) => p.clone().addScaledVector(up, u).toArray()
  W.fov(55)
  W.set(
    at(ev.chamber.p.clone().addScaledVector(ev.chamber.side, 1.2).addScaledVector(ev.chamber.along, -2.5), 1.8),
    at(ev.chamber.p.clone().addScaledVector(ev.chamber.side, -2.9), 1.7),
  )
  await sleep(800)
  await shot('holo')
  W.set(at(ev.end.p.clone().addScaledVector(ev.end.along, -4), 1.9), at(ev.end.p.clone().addScaledVector(ev.end.along, 1), 2.3))
  await sleep(500)
  await shot('mural')
  W.set(at(ev.probe.p.clone().addScaledVector(ev.probe.side, -2).addScaledVector(ev.probe.along, -1.5), 1.4), at(ev.probe.p, 0.3))
  await sleep(500)
  await shot('probe')
  W.set(at(ev.chamber.p.clone().addScaledVector(ev.chamber.along, -5), 1.6), at(ev.chamber.p.clone().addScaledVector(ev.chamber.along, -9), 1.6))
  await sleep(500)
  await shot('glyphs')
  // The ship lands; the creature is there now.
  window.__alien.land()
  await sleep(1500)
  const sp = window.__cave.spot.p
  W.set(at(ev.chamber.p.clone().addScaledVector(ev.chamber.along, -1), 1.6), at(sp, 1.6))
  await sleep(1500)
  await shot('creature')
  W.release()
  W.fov(62)
  return 'ok'
} catch (e) {
  return 'ERR ' + ((e && e.stack) || e)
}
