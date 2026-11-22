// The hidden crater, its cave and the alien ship (dev server). Teleports the rover along the cave and
// shoots from the game's own camera; lands the ship at once (__alien.land()).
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
  const THREE = await import('/node_modules/.vite/deps/three.js')
  const C = await import('/src/experience/world/cavePlace.ts')
  const PL = await import('/src/experience/world/planet.ts')
  const { cinema } = await import('/src/experience/world/cinema.ts')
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
  // Overview of the crater from above the rim.
  place(30, 25, 0, -10)
  await sleep(5000)
  const W = window.__cam
  const ov = local(25, 45, 40),
    tg = local(5, -20, 0)
  W.set(ov.toArray(), tg.toArray())
  await sleep(1500)
  await shot('overview')
  const sv = local(95, -10, 12),
    st = local(60, -35, 2)
  W.set(sv.toArray(), st.toArray())
  await sleep(2500)
  await shot('ship')
  W.release()
  // At the mouth, then inside, then at the chamber, then the cutting.
  const T = C.TUBE
  const stops = [
    ['mouth', [0, 2], 0],
    ['in', [1, 2], 0.45],
    ['chamber', [2, 3], 0.5],
    ['bend', [3, 4], 0.2],
    ['out', [6, 7], 0.6],
  ]
  for (const [n, [i, j], f] of stops) {
    const e = T[i][0] + (T[j][0] - T[i][0]) * f,
      s = T[i][1] + (T[j][1] - T[i][1]) * f
    if (n === 'mouth') place(T[0][0] + 2, T[0][1] + 14, T[0][0], T[0][1])
    else place(e, s, T[j][0], T[j][1])
    await sleep(4500)
    await shot(n)
  }
  return { cave: cinema.cave, bars: cinema.bars }
} catch (e) {
  return String((e && e.stack) || e)
}
