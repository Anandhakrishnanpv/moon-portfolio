// The research hall lit as a working lab, its crew of eight at work (dev server): the rover parked in the
// hall (so the lab lighting is on), shots from the game's camera and from a few angles across the hall.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/hall.js shots/hl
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
const { cinema } = await import('/src/experience/world/cinema.ts')
const fac = window.__cave.built.facility
const WS = fac.workstations
const dais = fac.dais.p
const b = window.__rover.sim.current.body
// The rover driven into the hall as the cave script does: placed on the passage floor (the cut ground,
// world/cavePlace.ts) at the hall's start, facing its middle, then driven a little way in.
const C = await import('/src/experience/world/cavePlace.ts')
const PL = await import('/src/experience/world/planet.ts')
const local = (e, s, lift = 0.9) => {
  const d = new V3(...C.dirOfLocal(e, s))
  return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift)
}
// On the hall's floor (the workstations stand on it), between the entrance-side tube and the dais, facing
// the dais; held there for 2 s while the physics ground under it is rebuilt with the slot cut (in a
// worker) — set down at once, the uncut ground pushed it back up to the surface.
const floor = WS[6].p.clone().lerp(dais, 0.45)
const up = floor.clone().sub(PL.CENTRE).normalize()
const p = floor.clone().addScaledVector(up, 0.9)
const fwd = dais.clone().sub(p); fwd.addScaledVector(up, -fwd.dot(up)).normalize()
const q = new Q().setFromRotationMatrix(new M4().makeBasis(fwd, up, fwd.clone().cross(up)))
for (let k = 0; k < 25; k++) {
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(100)
}
await sleep(1500)
await sleep(5000)
const log = [['cave', +cinema.cave.toFixed(2), 'lab', +cinema.lab.toFixed(2), 'crew', WS.map((w) => w.task).join(',')]]
await shot('game')
const W = window.__cam
const at = (v, a, h) => v.clone().addScaledVector(up, h).addScaledVector(fwd, a)
W.set(at(dais, -9, 3.2).toArray(), at(dais, 0, 1.4).toArray()); await sleep(1200); await shot('dais')
W.set(at(WS[0].p, -3.2, 2.6).toArray(), at(WS[0].p, 0, 1.3).toArray()); await sleep(1200); await shot('console')
W.set(at(WS[5].p, -3, 2.2).toArray(), at(WS[5].p, 1, 1.6).toArray()); await sleep(1200); await shot('tube')
W.set(at(dais, -16, 7).toArray(), at(dais, 2, 1).toArray()); await sleep(1200); await shot('wide')
W.release()
return log
