// The hidden crater, its cave, the encounter (dev server). Lands the ship at once (__alien.land()), places
// the rover along the cave and shoots from the game's own camera; then plays the encounter through.
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/cave.js shots/cv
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
await sleep(3000)
try {
  // (three's classes from objects in the scene: a second dev server can leave the optimised-deps path stale)
  const P0 = window.__rover.pose.current
  const THREE = { Vector3: P0.position.constructor, Quaternion: window.__rover.body.current.rotation().constructor === Object ? null : null, Matrix4: null }
  {
    const cam = window.__rover.rig?.wheels?.[0]?.pivot
    THREE.Quaternion = cam.quaternion.constructor
    THREE.Matrix4 = cam.matrix.constructor
  }
  const C = await import('/src/experience/world/cavePlace.ts')
  const PL = await import('/src/experience/world/planet.ts')
  const { story } = await import('/src/experience/world/story.ts')
  const b = window.__rover.sim.current.body
  const local = (e, s, lift = 0.9) => {
    const d = new THREE.Vector3(...C.dirOfLocal(e, s))
    return PL.groundPoint(PL.CENTRE.clone().addScaledVector(d, PL.PLANET_R)).addScaledVector(d, lift)
  }
  const place = (e, s, e2, s2) => {
    const p = local(e, s)
    const up = p.clone().sub(PL.CENTRE).normalize()
    const fwd = local(e2, s2).sub(p)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, fwd.clone().cross(up)))
    b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
    b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true)
    b.setLinvel({ x: 0, y: 0, z: 0 }, true)
    b.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  window.__alien.land()
  const W = window.__cam
  const T = C.TUBE
  const log = []
  // Overview of the crater from above the south rim; the mouth from the crater floor.
  place(5, 20, 0, -10)
  await sleep(5000)
  W.set(local(10, 48, 38).toArray(), local(0, -12, 0).toArray())
  await sleep(1500)
  await shot('overview')
  W.set(local(4, 2, 2.2).toArray(), local(0, -19, 2).toArray())
  await sleep(1500)
  await shot('mouth')
  W.set(local(72, 30, 14).toArray(), local(45, 0, 2).toArray())
  await sleep(1500)
  await shot('ship')
  W.release()
  // The hall seen whole, from high at its entrance and from over the dais (a free camera: what the
  // headlamp doesn't reach is dark, as it should be — these show its glow and shapes).
  const hp = (e, s, up) => local(e, s, up).toArray()
  W.set(hp(8.6, -61, 6), hp(9.5, -80, 2))
  await sleep(1500)
  await shot('hall-wide')
  W.set(hp(2, -66, 4.5), hp(2.5, -74, 2.5))
  await sleep(1200)
  await shot('hall-dais')
  W.set(hp(17, -70, 3), hp(22, -80, 2))
  await sleep(1200)
  await shot('hall-tubes')
  W.release()
  // Driving in: the game's camera at points along the passage.
  for (const [n, i, f] of [
    ['enter', 1, 0.3],
    ['squeeze', 3, 0.3],
    ['descent', 6, 0.3],
    ['hall', 7, 0.35],
    ['hall2', 8, 0.15],
  ]) {
    const e = T[i][0] + (T[i + 1][0] - T[i][0]) * f,
      s = T[i][1] + (T[i + 1][1] - T[i][1]) * f
    place(e, s, T[i + 1][0], T[i + 1][1])
    await sleep(4000)
    await shot(n)
    log.push([n, story.phase, Math.round(PL.altitude(new THREE.Vector3(b.translation().x, b.translation().y, b.translation().z)) * 100) / 100])
  }
  // The encounter: from the hall's entrance (the eyes far off in the dark), then nearer, facing it.
  place(T[7][0], T[7][1], C.CREATURE_AT[0], C.CREATURE_AT[1])
  await sleep(3000)
  await shot('eyes')
  const e = T[8][0] + (T[9][0] - T[8][0]) * 0.45,
    s = T[8][1] + (T[9][1] - T[8][1]) * 0.45
  place(e, s, C.CREATURE_AT[0], C.CREATURE_AT[1])
  for (let k = 0; k < 40 && story.phase !== 'encounter'; k++) await sleep(100)
  log.push(['phase', story.phase])
  await sleep(1200)
  await shot('encounter')
  for (let k = 0; k < 40 && story.phase !== 'trip'; k++) await sleep(100)
  await sleep(2200)
  await shot('trip1')
  await sleep(3000)
  await shot('trip2')
  for (let k = 0; k < 60 && story.phase !== 'wake'; k++) await sleep(100)
  await sleep(2500)
  await shot('wake')
  log.push(['after', story.phase])
  {
    // Woken outside: on the ground (not inside the hill), on its wheels.
    const H = await import('/src/experience/terrain/heightfield.ts')
    const t = b.translation(), r = b.rotation()
    const P = new THREE.Vector3(t.x, t.y, t.z)
    const u = P.clone().sub(PL.CENTRE).normalize()
    const cu = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w))
    const over = P.distanceTo(PL.CENTRE) - PL.PLANET_R - H.heightAtDir(u.x, u.y, u.z, 0.25)
    log.push(['woke', 'over ground', +over.toFixed(2), 'up', +cu.dot(u).toFixed(2)])
  }
  for (let k = 0; k < 60 && story.phase !== 'depart'; k++) await sleep(250)
  await sleep(4000)
  await shot('depart')
  await sleep(8000)
  await shot('depart2')
  log.push(['end', story.phase])
  return log
} catch (e) {
  return String((e && e.stack) || e)
}
