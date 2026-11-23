// Line probe (dev server): the rover on the open hill above the research hall (it must stay daylight,
// no headlamp), and aerial views of the ground over the passage (no slabs, seams or lines).
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/overcave.js shots/oc
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const THREE = await import('/node_modules/.vite/deps/three.js')
const C = await import('/src/experience/world/cavePlace.ts')
const PL = await import('/src/experience/world/planet.ts')
const { cinema } = await import('/src/experience/world/cinema.ts')
const b = window.__rover.sim.current.body
const local = (e, s, lift = 0.9) => {
  const d = new THREE.Vector3(...C.dirOfLocal(e, s))
  return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift)
}
const place = (e, s, e2, s2, lift = 1.2) => {
  const p = local(e, s, lift)
  const up = p.clone().sub(PL.CENTRE).normalize()
  const fwd = local(e2, s2).sub(p); fwd.addScaledVector(up, -fwd.dot(up)).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, fwd.clone().cross(up)))
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const log = []
// On top of the hall, driving across it.
place(-12, -72, 30, -72, 3)
await sleep(4000)
key('keydown', 'KeyW'); await sleep(2500)
log.push(['over hall', +cinema.cave.toFixed(2)]); await shot('hill')
await sleep(2500); key('keyup', 'KeyW')
log.push(['over hall 2', +cinema.cave.toFixed(2)]); await shot('hill2')
const W = window.__cam, S = window.__scene
W.set(local(40, -110, 30).toArray(), local(5, -45, 0).toArray()); await sleep(2500)
await shot('a')
const net = S.getObjectByName('base-network'); net.visible = false
await sleep(500); await shot('nonet')
net.visible = true
W.set(local(30, -100, 6).toArray(), local(33, -82, 0).toArray()); await sleep(2000)
await shot('near')
W.release()
return 'ok'
