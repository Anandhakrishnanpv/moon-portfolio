// The lift (experience/cave/lift.ts): drive onto the platform in the cave's mouth, ride down while the caves load,
// set down at the Shaft Foot; then E on the pad and ride back up. Shots along the way, the ride's times, the worst
// frames, where it ends. Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/lift.js shots/lf
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { mouthFrame } = await import('/src/experience/cave/CaveMouth.tsx')
const { useCave } = await import('/src/stores/cave.ts')
const { lift } = await import('/src/experience/cave/lift.ts')
const out = {}
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover
const body = () => R.sim.current.body
const m = mouthFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(m.q).add(m.origin)
const q0 = m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2))
body().setTranslation(L(0, 1.2, 16), true); body().setRotation(q0, true); body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true)
R.sim.current.state.reset = true
await sleep(3000)
await shot('a-mouth')
// frame times through the ride
let worst = 0, last = performance.now(), frames = 0, run = true
const watch = () => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; frames++; if (run) requestAnimationFrame(watch) }
key('keydown', 'KeyW')
let phase = 'surface'
for (let i = 0; i < 200 && phase === 'surface'; i++) { await sleep(100); phase = useCave.getState().phase }
key('keyup', 'KeyW')
if (phase === 'surface') return { fail: 'never boarded' }
const t0 = performance.now(); last = t0; requestAnimationFrame(watch)
const shotsAt = [1.5, 4, 7, 10]
let k = 0
for (let i = 0; i < 600 && useCave.getState().phase === 'down'; i++) {
  await sleep(100)
  const s = (performance.now() - t0) / 1000
  if (k < shotsAt.length && s > shotsAt[k]) { await shot('b-down-' + shotsAt[k]); k++ }
  if (lift.where === 'cave' && !out.crossS) { out.crossS = +s.toFixed(1); await shot('c-crossed') }
}
run = false
out.downS = +((performance.now() - t0) / 1000).toFixed(1)
out.downWorstMs = Math.round(worst)
out.downFps = Math.round(frames / out.downS)
out.phase = useCave.getState().phase
await sleep(1500)
await shot('d-below')
const lay = await import('/src/experience/cave/layout.ts')
const p = R.pose.current.position
out.offPad = +Math.hypot(p.x - lay.U0[0] - lay.LIFT_PAD.x, p.z - lay.U0[2] - lay.LIFT_PAD.z).toFixed(2)
out.liftHere = useCave.getState().liftHere
out.prompt = document.querySelector('.cave-lift')?.innerText
// up
key('keydown', 'KeyE'); await sleep(50); key('keyup', 'KeyE')
await sleep(300)
out.upPhase = useCave.getState().phase
const t1 = performance.now(); worst = 0; frames = 0; last = t1; run = true; requestAnimationFrame(watch)
k = 0
for (let i = 0; i < 600 && useCave.getState().phase === 'up'; i++) {
  await sleep(100)
  const s = (performance.now() - t1) / 1000
  if (k < 3 && s > [2, 5, 8][k]) { await shot('e-up-' + [2, 5, 8][k]); k++ }
}
run = false
out.upS = +((performance.now() - t1) / 1000).toFixed(1)
out.upWorstMs = Math.round(worst)
out.endPhase = useCave.getState().phase
await sleep(1500)
await shot('f-top')
const { worldToMouth } = await import('/src/systems/autodrive/caveRun.ts')
const l = worldToMouth(R.pose.current.position)
out.topLocal = [l.x, l.y, l.z].map((x) => +x.toFixed(2))
out.topFacingOut = +R.pose.current.forward.clone().applyQuaternion(m.q.clone().invert()).z.toFixed(2) // (+1: facing out)
key('keydown', 'KeyW'); await sleep(2500); key('keyup', 'KeyW')
const l2 = worldToMouth(R.pose.current.position)
out.droveOutTo = +l2.z.toFixed(1)
await shot('g-out')
return out
