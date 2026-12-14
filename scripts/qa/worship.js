// The mini workers' night, start to end, in 20 shots (dev server): the villages at the horn, the march across the
// plain, the climb up the causeway, into the bore; the worship in the Hall of the Maker (the bowing wave, the red
// eyes, the figure over them); and at dawn, coming up out of the Crack.
// Usage: QA_LIMIT=1500 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf" scripts/qa/worship.js shots/w
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(15000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { CENTRE, chartPoint } = await import('/src/experience/world/planet.ts')
const { VILLAGES, CRACK } = await import('/src/content/villages.ts')
const { crackFrame, CRACK_H, crackToWorld, RAMP_FOOT_Z } = await import('/src/experience/temple/crackPlace.ts')
const { HORN, DAWN_OUT } = await import('/src/systems/crowd/ritual.ts')
const { useCave } = await import('/src/stores/cave.ts')
const cam = window.__cam
const clock = window.__clock
const M = window.__minis
const out = { shots: [] }
let n = 0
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
const snap = async (name, from, to, wait = 1500) => {
  setUp(from, to)
  await sleep(300)
  cam.set(from.toArray(), to.toArray())
  await sleep(wait)
  const id = String(++n).padStart(2, '0') + '-' + name
  await shot(id)
  out.shots.push(id)
}
// the crowd's centre of mass of those on the ritual (where the procession is)
const marchers = () => M.minis.filter((m) => m.act === 'ritual' && m.line !== -2)
const middle = () => { const l = marchers(); const c = new THREE.Vector3(); l.forEach((m) => c.add(m.pos)); return l.length ? c.divideScalar(l.length) : null }

// ── dusk: the horn ──
clock.held = false
clock.t = HORN - 6
const first = VILLAGES[5] // (Tinker's Hollow, the farthest: it sets out at the horn)
await snap('dusk-village-before-the-horn', at(first.x + 14, first.z + 16, 3), at(first.x, first.z, 0.5), 4000)
await sleep(4000)
await snap('the-horn-they-set-out', at(first.x + 10, first.z + 30, 6), at(first.x, first.z + 5, 0.5), 3000)
await sleep(20000)
let c = middle()
const side = (c) => new THREE.Vector3(1, 0, 0).cross(up(c)).normalize()
if (c) await snap('the-march-across-the-plain', c.clone().addScaledVector(up(c), 12).addScaledVector(side(c), 22), c, 800)
await sleep(40000)
c = middle()
if (c) await snap('villages-converging', c.clone().addScaledVector(up(c), 30).addScaledVector(side(c), 30), c, 800)
await sleep(40000)
const muster = crackToWorld(0, 0, RAMP_FOOT_Z + 14)
await snap('mustering-at-the-causeway-foot', crackToWorld(18, 6, RAMP_FOOT_Z + 30), muster, 800)
await sleep(15000)
await snap('climbing-the-causeway', crackToWorld(12, 7, RAMP_FOOT_Z + 6), crackToWorld(0, CRACK_H * 0.5, (RAMP_FOOT_Z) * 0.5), 800)
await sleep(15000)
await snap('into-the-bore', crackToWorld(9, CRACK_H + 7, 16), crackToWorld(0, CRACK_H, 0), 800)
out.duringNight = JSON.stringify(M.ritual)

// ── dawn: up out of the Crack ──
clock.t = DAWN_OUT - 3
await sleep(12000)
await snap('dawn-coming-up-out-of-the-crack', crackToWorld(10, CRACK_H + 6, 18), crackToWorld(0, CRACK_H, 2), 600)
await sleep(12000)
await snap('dawn-down-the-causeway-home', crackToWorld(14, 5, RAMP_FOOT_Z - 6), crackToWorld(0, CRACK_H * 0.5, RAMP_FOOT_Z * 0.6), 600)

// ── the night below: the Hall of the Maker ──
clock.held = true
clock.t = 900
cam.release()
window.__camera.up.set(0, 1, 0)
const R = window.__rover
const body = () => R.sim.current.body
const f = crackFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(f.q).add(f.origin)
body().setTranslation(L(0, CRACK_H + 1.4, 12), true)
body().setRotation(f.q.clone(), true)
await sleep(2000)
body().setTranslation(L(0, CRACK_H + 1.4, 0), true)
for (let i = 0; i < 700 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.below = useCave.getState().phase
await sleep(4000)
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
const H = lay.HALL
const P = (x, y, z) => new THREE.Vector3(U.x + H.x + x, U.y + H.floor + y, U.z + H.z + z)
// park the rover at the Hall's edge, out of shot
body().setTranslation(P(H.rx - 5, 1.4, 0), true)
body().setLinvel({ x: 0, y: 0, z: 0 }, true)
await sleep(3000)
await snap('hall-the-maker-and-the-faithful', P(34, 7, 10), P(0, 16, 0), 3000)
await snap('the-bow-wave-1', P(26, 3, 14), P(0, 2, 0), 400)
await sleep(1600)
await snap('the-bow-wave-2', P(26, 3, 14), P(0, 2, 0), 400)
await sleep(1600)
await snap('the-bow-wave-3', P(26, 3, 14), P(0, 2, 0), 400)
await snap('red-eyes-facing-the-figure', P(9, 1.4, 2), P(18, 0.8, 6), 1200)
await snap('behind-the-faithful-looking-up', P(-30, 1.6, -4), P(0, 22, 0), 1200)
await snap('from-above-the-rings', P(4, 34, 4), P(0, 0, 0), 1200)
await snap('the-figure-looking-down-on-them', P(3, 30, 9), P(14, 0, 14), 1200)
await snap('a-row-bowing-side-on', P(20, 1.2, -9), P(20, 1, 9), 1200)
await snap('the-stones-and-the-red-light', P(-18, 4, 26), P(-30, 6, -10), 1200)
// the Hall emptying before dawn
clock.t = DAWN_OUT + 25
await snap('before-dawn-the-hall-empties', P(34, 7, 10), P(0, 10, 0), 2000)
cam.release()
window.__camera.up.set(0, 1, 0)
window.__camera.up.set(0, 1, 0)
return out
