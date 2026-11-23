// Driving down the passage into the research hall (dev server): the rover set in the passage before the
// hall, driven forward; it must get into the hall (no wall across the way in). Reports how far along the
// passage it got (fractional path index: the hall starts at 7.15) and its speed on the way.
// Usage: QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/drivein.js shots/di
for (let i = 0; i < 1200; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const P0 = window.__rover.pose.current
const V3 = P0.position.constructor
const cam = window.__rover.rig?.wheels?.[0]?.pivot
const Q = cam.quaternion.constructor, M4 = cam.matrix.constructor
const C = await import('/src/experience/world/cavePlace.ts')
const PL = await import('/src/experience/world/planet.ts')
const H = await import('/src/experience/terrain/heightfield.ts')
const b = window.__rover.sim.current.body
const T = C.TUBE
const base = H.caveBase()
// On the passage floor at T[4] (well before the hall), facing down it.
const floorAt = (e, s, f) => {
  const d = new V3(...C.dirOfLocal(e, s))
  return PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R + base + f)
}
const p = floorAt(T[4][0], T[4][1], T[4][2] + 0.9)
const up = p.clone().sub(PL.CENTRE).normalize()
const fwd = floorAt(T[5][0], T[5][1], T[5][2]).sub(p); fwd.addScaledVector(up, -fwd.dot(up)).normalize()
const q = new Q().setFromRotationMatrix(new M4().makeBasis(fwd, up, fwd.clone().cross(up)))
for (let k = 0; k < 25; k++) {
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(100)
}
await sleep(1500)
const where = () => {
  const t = b.translation()
  const d = new V3(t.x, t.y, t.z).sub(PL.CENTRE).normalize()
  const l = C.localOf(d.x, d.y, d.z)
  return l ? +C.insideOnTube(l[0], l[1]).i.toFixed(2) : -1
}
const log = [['start', where()]]
// Drive on, steering toward the next path point as it goes (a simple pilot).
key('keydown', 'KeyW')
let best = 0
for (let k = 0; k < 140; k++) {
  await sleep(100)
  const i = where()
  best = Math.max(best, i)
  const n = Math.min(T.length - 1, Math.floor(i) + 1)
  const t = b.translation(), r = b.rotation()
  const P = new V3(t.x, t.y, t.z)
  const u = P.clone().sub(PL.CENTRE).normalize()
  const f = new V3(1, 0, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w))
  const to = floorAt(T[n][0], T[n][1], T[n][2]).sub(P)
  to.addScaledVector(u, -to.dot(u))
  const side = f.clone().cross(u).dot(to.normalize())
  key('keyup', 'KeyA'); key('keyup', 'KeyD')
  if (side > 0.12) key('keydown', 'KeyD'); else if (side < -0.12) key('keydown', 'KeyA')
  if (k % 20 === 0) log.push(['t', k / 10, 'i', i, 'km/h', +(Math.abs(window.__rover.pose.current.speed || 0) * 3.6).toFixed(1)])
  if (i > 7.6) break
}
key('keyup', 'KeyW'); key('keyup', 'KeyA'); key('keyup', 'KeyD')
log.push(['furthest', best, best > 7.15 ? 'IN THE HALL' : 'STOPPED SHORT'])
await shot('in')
return log
