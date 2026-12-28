// The reset button (dev server): the rover laid on its side on a slope; O pressed; within a second (well
// before the 2.5 s automatic righting) it must stand upright on the ground. Also: O on flat ground, upright.
// Usage: QA_SIZE=1280,720 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/reset.js shots/rz
for (let i = 0; i < 1200; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space'); await sleep(60); key('keyup', 'Space')
await sleep(2500)
const THREE = await import('/node_modules/.vite/deps/three.js')
const C = await import('/src/experience/world/craterPlace.ts')
const PL = await import('/src/experience/world/planet.ts')
const H = await import('/src/experience/terrain/heightfield.ts')
const b = window.__rover.sim.current.body
const local = (e, s, lift = 0) => {
  const d = new THREE.Vector3(...C.dirOfLocal(e, s))
  return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift)
}
const state = () => {
  const t = b.translation(), r = b.rotation()
  const P = new THREE.Vector3(t.x, t.y, t.z)
  const u = P.clone().sub(PL.CENTRE).normalize()
  const cu = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
  const g = PL.CENTRE.clone().addScaledVector(u, PL.PLANET_R + H.heightAtDir(u.x, u.y, u.z, 0.25))
  return { up: +cu.dot(u).toFixed(2), over: +P.clone().sub(g).dot(u).toFixed(2) }
}
const out = []
for (const [name, e, s, side] of [['slope, on its side', 22, 6, true], ['flat, on its side', 60, 40, true]]) {
  const p = local(e, s, 1.2)
  const up = p.clone().sub(PL.CENTRE).normalize()
  const fwd = new THREE.Vector3(1, 0, 0); fwd.addScaledVector(up, -fwd.dot(up)).normalize()
  const right = fwd.clone().cross(up)
  // on its side: the chassis' up laid along the ground
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, side ? right : up, fwd.clone().cross(side ? right : up)))
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(1200)
  const before = state()
  key('keydown', 'KeyO'); await sleep(60); key('keyup', 'KeyO')
  await sleep(900)
  const after = state()
  await sleep(2500)
  const settled = state()
  out.push([name, 'before', before, 'after 0.9 s', after, 'settled', settled])
  await shot(name.split(',')[0])
}
return out
