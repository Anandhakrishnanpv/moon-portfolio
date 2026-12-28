// Respawn (dev server): the rover rolled upside down on a slope (the hidden crater's inner wall, and its
// rim) must come back on its wheels on the ground, not sunk into the slope (rover/vehicle.ts recover).
// Reports, after it has righted and settled: the chassis' up · local up, the slope there, and how high the
// body sits over the ground (a flat-ground rest is ~0.3 m; sunk shows as negative).
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/respawn.js shots/rs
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
const out = []
for (const [name, e, s, ex, es] of [['wall', 22, 6, 0, 0], ['rim', 28, -14, 0, 0], ['wall2', -18, 16, 0, 0]]) {
  const p = local(e, s, 0.6)
  const up = p.clone().sub(PL.CENTRE).normalize()
  const fwd = local(ex, es).sub(p); fwd.addScaledVector(up, -fwd.dot(up)).normalize()
  // upside down: the chassis' up pointing into the ground
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up.clone().negate(), fwd.clone().cross(up.clone().negate())))
  b.setTranslation({ x: p.x, y: p.y, z: p.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  window.__cam.set(p.clone().addScaledVector(up, 4).addScaledVector(fwd, -9).toArray(), p.toArray())
  await sleep(7000)
  const t = b.translation(), r = b.rotation()
  const P = new THREE.Vector3(t.x, t.y, t.z), Q = new THREE.Quaternion(r.x, r.y, r.z, r.w)
  const u = P.clone().sub(PL.CENTRE).normalize()
  const cu = new THREE.Vector3(0, 1, 0).applyQuaternion(Q)
  const g = PL.CENTRE.clone().addScaledVector(u, PL.PLANET_R + H.heightAtDir(u.x, u.y, u.z, 0.25))
  // the slope: the ground's normal from samples 1 m around
  const s1 = local(e + 1, s), s2 = local(e - 1, s), s3 = local(e, s + 1), s4 = local(e, s - 1)
  const n = s1.clone().sub(s2).cross(s3.clone().sub(s4)).normalize(); if (n.dot(u) < 0) n.negate()
  out.push([name, 'up', +cu.dot(u).toFixed(2), 'slope°', Math.round((Math.acos(Math.min(1, n.dot(u))) * 180) / Math.PI), 'over ground', +P.clone().sub(g).dot(u).toFixed(2)])
  await shot(name)
}
window.__cam.release()
return out
