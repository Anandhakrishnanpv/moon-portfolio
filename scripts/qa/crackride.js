// The Crack's lift (experience/temple/CrackGate.tsx, cave/CaveDirector.tsx): drive up the causeway at full speed,
// onto the dais; the lift takes the rover and rides down to the Crack Foot. Where it was caught and how fast, the
// ride's length, the frames over 60 ms. Works on the dev server or on a build made with VITE_QA=1 (window handles).
// Usage: node scripts/qa.mjs "http://localhost:5211/?x=skipstart,noperf" scripts/qa/crackride.js shots/ck
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done') && window.__lift && window.__rover) break; await sleep(100) }
if (!window.__lift) return 'no handles (dev server, or a VITE_QA=1 build)'
await sleep(4000)
const { lift, useCave, cp, THREE } = window.__lift
const out = {}
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover
const body = () => R.sim.current.body
const f = cp.crackFrame()
const Z0 = cp.RAMP_TOP_Z + 30
body().setTranslation(cp.crackToWorld(0, cp.causewayY(0, Z0) + 1.2, Z0), true)
body().setRotation(f.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)), true)
body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true)
await sleep(3000)
await shot('a-causeway')
let last = performance.now(), run = true
const long = [], t00 = performance.now()
const watch = () => { const t = performance.now(); const d = t - last; if (d > 60) long.push([+((t - t00) / 1000).toFixed(2), Math.round(d), useCave.getState().phase]); last = t; if (run) requestAnimationFrame(watch) }
requestAnimationFrame(watch)
key('keydown', 'KeyW')
let phase = 'surface', v = 0, r = 0
for (let i = 0; i < 400 && phase === 'surface'; i++) {
  await sleep(25)
  phase = useCave.getState().phase
  if (phase === 'surface') { v = R.pose.current.speed; const l = cp.worldToCrack(R.pose.current.position); r = Math.hypot(l.x, l.z) }
}
key('keyup', 'KeyW')
if (phase === 'surface') return { fail: 'never boarded', at: cp.worldToCrack(R.pose.current.position).toArray() }
const tb = performance.now()
out.boardAt = +((tb - t00) / 1000).toFixed(2)
out.caughtKmh = Math.round(v * 3.6)
out.caughtR = +r.toFixed(1)
const shotsAt = (window.__shots ?? '').split(',').filter(Boolean).map(Number)
for (let i = 0; i < 900 && useCave.getState().phase === 'down'; i++) {
  await sleep(50)
  const s = (performance.now() - tb) / 1000
  if (shotsAt.length && s > shotsAt[0]) await shot('b-' + shotsAt.shift())
  if (!out.readyS && useCave.getState().ready) out.readyS = +s.toFixed(1)
}
out.rideS = +((performance.now() - tb) / 1000).toFixed(1)
out.phase = useCave.getState().phase
await sleep(3000)
run = false
await shot('c-foot')
out.long = long
return out
