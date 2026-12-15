// Both lifts (the Crack's and the cave mouth's): crept onto at under 3 km/h, ridden down, driven off and back onto the pad,
// ridden up, driven off. How far the rover drops on the way on, and how far it moves against the deck while it rides.
// Usage (dev server): QA_LIMIT=400 node scripts/qa.mjs "http://localhost:5210/?clock=900&x=skipstart,noperf" scripts/qa/lifts.js shots/lf
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done') && window.__lift && window.__rover) break; await sleep(100) }
await sleep(9000)
const { lift, useCave, cp, THREE } = window.__lift
const lm = await import('/src/experience/cave/lift.ts')
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const R = window.__rover, body = () => R.sim.current.body
const phase = () => useCave.getState().phase
const out = {}
const obj = () => R.rig.wheels[0].pivot.parent
// the rover's drawn place on the deck, every frame while the lift runs: it must not move
const watch = { on: false, y: [], d: [], depths: [] }
const tick = () => {
  if (watch.on && lift.moving) {
    const p = obj().getWorldPosition(new THREE.Vector3()).sub(lift.pos).applyQuaternion(lift.q.clone().invert())
    watch.y.push(p.y); watch.d.push(Math.hypot(p.x, p.z)); watch.depths.push(useCave.getState().depth)
  }
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
const spread = (a) => a.length ? +((Math.max(...a) - Math.min(...a)) * 1000).toFixed(1) : null
for (const gate of ['crack', 'mouth']) {
  const m = lm.liftMouth(gate)
  const W = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(m.q).add(m.origin)
  const put = async (x, z, yaw, y = 1.0) => {
    body().setTranslation(W(x, m.floorY + y, m.padZ + z), true)
    body().setRotation(m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)), true)
    body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true)
    await sleep(1800)
  }
  const o = (out[gate] = {})
  await put(0, 8, Math.PI / 2)
  await shot(gate + '-front')
  // creep in: taps of W, under 2 km/h, as in the recording
  const t0 = performance.now()
  let minY = 9, vmax = 0
  while (phase() === 'surface' && performance.now() - t0 < 40000) {
    const v = R.pose.current.speed
    key(v < 0.5 ? 'keydown' : 'keyup', 'KeyW')
    await sleep(30)
    const l = lm.worldToGate(R.pose.current.position, gate)
    minY = Math.min(minY, l.y - m.floorY); vmax = Math.max(vmax, v)
    o.r = +Math.hypot(l.x, l.z - m.padZ).toFixed(2)
  }
  key('keyup', 'KeyW')
  o.creep = { boarded: phase() === 'down', s: +((performance.now() - t0) / 1000).toFixed(1), vmaxKmh: +(vmax * 3.6).toFixed(1), lowest: +minY.toFixed(2) }
  watch.on = true; watch.y = []; watch.d = []; watch.depths = []
  await sleep(4500); await shot(gate + '-ride')
  for (let i = 0; i < 900 && phase() === 'down'; i++) await sleep(50)
  o.down = { phase: phase(), frames: watch.y.length, wobbleMm: spread(watch.y), slideMm: spread(watch.d) }
  watch.on = false
  await sleep(2500); await shot(gate + '-foot')
  // off the pad and back on
  key('keydown', 'KeyW'); await sleep(2600); key('keyup', 'KeyW'); await sleep(1500)
  const dist = () => Math.hypot(R.pose.current.position.x - lift.pos.x, R.pose.current.position.z - lift.pos.z)
  o.offPad = +dist().toFixed(1)
  await shot(gate + '-off')
  // set down 8 m from the pad, facing it, and crept over the collar onto the deck
  const back = new THREE.Vector3().copy(R.pose.current.position).sub(lift.pos).setY(0).normalize()
  body().setTranslation(lift.pos.clone().addScaledVector(back, 8).add(new THREE.Vector3(0, 1, 0)), true)
  body().setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(back.z, -back.x)), true)
  body().setLinvel({ x: 0, y: 0, z: 0 }, true); body().setAngvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(1800)
  let low = 9
  for (let i = 0; i < 900 && dist() > 0.8; i++) { key(R.pose.current.speed < 1.2 ? 'keydown' : 'keyup', 'KeyW'); low = Math.min(low, R.pose.current.position.y - lift.pos.y); await sleep(30) }
  o.padLowest = +low.toFixed(2)
  key('keyup', 'KeyW'); key('keydown', 'Space'); await sleep(1500); key('keyup', 'Space'); await sleep(800)
  o.backOn = +dist().toFixed(1); o.liftHere = useCave.getState().liftHere
  watch.on = true; watch.y = []; watch.d = []; watch.depths = []
  key('keydown', 'KeyE'); await sleep(80); key('keyup', 'KeyE')
  await sleep(9500); await shot(gate + '-up')
  for (let i = 0; i < 900 && phase() === 'up'; i++) await sleep(50)
  let stuck = 0, run = 0, jump = 0
  for (let i = 1; i < watch.depths.length; i++) { const d = watch.depths[i - 1] - watch.depths[i]; run = d < 1e-6 ? run + 1 : 0; stuck = Math.max(stuck, run); jump = Math.max(jump, Math.abs(d)) }
  o.up = { phase: phase(), frames: watch.y.length, wobbleMm: spread(watch.y), slideMm: spread(watch.d), stuckFrames: stuck, biggestStepM: +(jump * 652).toFixed(1) }
  watch.on = false
  await sleep(2500); await shot(gate + '-top')
  key('keydown', 'KeyW'); await sleep(3000); key('keyup', 'KeyW'); await sleep(800)
  const l = lm.worldToGate(R.pose.current.position, gate)
  o.drovOff = +Math.hypot(l.x, l.z - m.padZ).toFixed(1); o.phase = phase()
}
return out
