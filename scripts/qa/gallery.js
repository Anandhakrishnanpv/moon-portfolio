// A gallery of the mini workers' world (dev server), for the owner: the six villages close and from above, a
// storyteller telling, the racers, the journal full of tales, the procession at dusk, then down through the Crack
// and on to each of the eleven Moon-myth sets in the Deep with its plaque on screen.
// Usage: QA_LIMIT=1500 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf" scripts/qa/gallery.js shots/g
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(15000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE, chartPoint } = await import('/src/experience/world/planet.ts')
const { VILLAGES, CRACK } = await import('/src/content/villages.ts')
const { crackFrame, CRACK_H, crackToWorld } = await import('/src/experience/temple/crackPlace.ts')
const { HORN } = await import('/src/systems/crowd/ritual.ts')
const { useCave } = await import('/src/stores/cave.ts')
const cam = window.__cam
const clock = window.__clock
const out = { shots: [] }
const up = (p) => p.clone().sub(CENTRE).normalize()
const at = (x, z, h = 0) => { const p = chartPoint(x, z); return p.addScaledVector(up(p), h) }
const below = () => useCave.getState().phase === 'below'
// (the camera's up: the local up on the surface, the level's up below — else the horizon tilts away from the pole)
// (the camera rig takes its up from the rover's: so the rover is parked on the ground behind the camera, out of shot)
const { groundPoint } = await import('/src/experience/world/planet.ts')
const setUp = (from, to) => {
  if (below()) return
  const R0 = window.__rover.sim.current.body
  const back = from.clone().sub(to)
  back.addScaledVector(up(from), -back.dot(up(from))).setLength(16)
  const g = groundPoint(from.clone().add(back))
  const u = up(g)
  R0.setTranslation(g.addScaledVector(u, 1.4), true)
  R0.setRotation(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u), true)
  R0.setLinvel({ x: 0, y: 0, z: 0 }, true)
  R0.setAngvel({ x: 0, y: 0, z: 0 }, true)
}
const snap = async (name, from, to, wait = 2500) => {
  setUp(from, to)
  await sleep(300)
  cam.set(from.toArray(), to.toArray()); await sleep(wait); await shot(name); out.shots.push(name) }
clock.held = true
clock.t = 170
// the six villages
let k = 1
for (const v of VILLAGES) {
  const n = String(k++).padStart(2, '0')
  await snap(`v${n}-${v.id}-close`, at(v.x + 12, v.z + 14, 2.6), at(v.x - 2, v.z - 2, 0.6))
  await snap(`v${n}-${v.id}-above`, at(v.x + 38, v.z + 42, 26), at(v.x, v.z))
}
// a storyteller telling, its listeners round it
const M = window.__minis
let teller = null
for (let i = 0; i < 60 && !teller; i++) { teller = M.minis.find((m) => m.act === 'tell' && m.pos.distanceTo(m.target) < 1.5); if (!teller) await sleep(1000) }
if (teller) {
  const u = up(teller.pos)
  const side = new THREE.Vector3(1, 0, 0).cross(u).normalize()
  await snap('w01-storyteller', teller.pos.clone().addScaledVector(side, 6).addScaledVector(u, 2.2), teller.pos.clone().addScaledVector(u, 0.6))
}
// kids at play: someone in a game
const kid = M.minis.find((m) => m.act === 'game' && m.role === 'child')
if (kid) { const u = up(kid.pos); await snap('w02-children-playing', kid.pos.clone().add(new THREE.Vector3(5, 0, 5)).addScaledVector(u, 2.5), kid.pos.clone().addScaledVector(u, 0.4), 1200) }
// the racers
if (M.racers?.length) {
  const r = M.racers[0]
  await snap('w03-racers', r.pos.clone().addScaledVector(r.fwd, 26).addScaledVector(up(r.pos), 2.5).addScaledVector(r.up.clone().cross(r.fwd), 7), r.pos, 500)
}
out.standings = M.standings.map((s) => `${s.name} ${s.laps} laps`).join(', ')
// the journal, with tales heard
const { useSide } = await import('/src/systems/missions/side.ts')
const { LORE } = await import('/src/content/lore.ts')
useSide.getState().learn && LORE.slice(0, 8).forEach((p) => useSide.getState().learn(p.id))
const { useMap } = await import('/src/systems/map/pauseMap.ts')
cam.release()
window.__camera.up.set(0, 1, 0)
await sleep(500)
useMap.getState().set(true)
await sleep(2500)
document.querySelector('.journal')?.setAttribute('open', '')
await sleep(600)
await shot('w04-map-and-journal'); out.shots.push('w04-map-and-journal')
document.querySelector('.journal')?.scrollTo(0, 400)
await sleep(400)
await shot('w05-journal-tales'); out.shots.push('w05-journal-tales')
useMap.getState().set(false)
await sleep(800)
// the procession at dusk (the clock running from the horn)
clock.held = false
clock.t = HORN - 2
await sleep(150000)
await snap('p01-procession-causeway', at(CRACK.x + 22, CRACK.z + 80, 9), at(CRACK.x, CRACK.z + 35, 3), 1500)
await snap('p02-procession-dais', crackToWorld(14, CRACK_H + 8, 22), crackToWorld(0, CRACK_H, 0), 1500)
out.ritual = JSON.stringify(M.ritual)
// down through the Crack at night
clock.held = true
clock.t = 900
cam.release()
window.__camera.up.set(0, 1, 0)
const R = window.__rover
const body = () => R.sim.current.body
const f = crackFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(f.q).add(f.origin)
body().setTranslation(L(0, CRACK_H + 1.4, 6), true)
body().setRotation(f.q.clone(), true)
await sleep(1500)
body().setTranslation(L(0, CRACK_H + 1.4, 0), true)
for (let i = 0; i < 700 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.below = useCave.getState().phase
await sleep(4000)
// the eleven myth sets, each with its plaque on screen
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
for (let i = 0; i < lay.MYTH_COUNT && i < lay.MYTH_SITES.length; i++) {
  const s = lay.MYTH_SITES[i]
  const c = lay.CHAMBERS[s.chamber]
  const d = new THREE.Vector2(c.x - s.x, c.z - s.z).normalize()
  body().setTranslation({ x: U.x + s.x + d.x * 15, y: U.y + c.floor + 1.4, z: U.z + s.z + d.y * 15 }, true)
  body().setLinvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(2500)
  const from = new THREE.Vector3(U.x + s.x + d.x * 9 + d.y * 3, U.y + c.floor + 3.2, U.z + s.z + d.y * 9 - d.x * 3)
  const to = new THREE.Vector3(U.x + s.x, U.y + c.floor + 1.6, U.z + s.z)
  await snap(`m${String(i + 1).padStart(2, '0')}-myth-${s.myth}`, from, to, 3000)
}
cam.release()
window.__camera.up.set(0, 1, 0)
window.__camera.up.set(0, 1, 0)
return out
