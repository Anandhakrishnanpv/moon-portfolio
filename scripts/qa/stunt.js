// Stunt jumps (systems/stunts/stunts.ts, experience/stunts/Ramps.tsx): the rover is put 35 m before a ramp,
// facing it, and driven at it at turbo; the jump should be detected, the cinematic camera take the flight,
// and "Stunt jump completed" show after a clean landing. Ramp index from window.__qaRamp (default 0).
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/stunt.js shots/st
for (let i = 0; i < 600; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
const tap = async (c) => {
  key('keydown', c)
  await sleep(60)
  key('keyup', c)
}
await tap('Space')
await sleep(6000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { STUNT_JUMPS } = await import('/src/content/stunts.ts')
const { lastJump, useStunts } = await import('/src/systems/stunts/stunts.ts')
const { chartPoint, frameAt, frameQuaternion } = await import('/src/experience/world/planet.ts')
const j = STUNT_JUMPS[window.__qaRamp ?? 0]
const back = 35
const p = chartPoint(j.x - Math.cos(j.heading) * back, j.z + Math.sin(j.heading) * back, 1.2)
const b = window.__rover.sim.current.body
const f = frameAt(p)
// (the heading at the start point, toward the ramp)
const ramp = chartPoint(j.x, j.z)
const { headingAt } = await import('/src/experience/world/planet.ts')
const h = headingAt(f, ramp.clone().sub(p))
b.setTranslation({ x: p.x, y: p.y, z: p.z }, true)
b.setRotation(frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h)), true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
b.setAngvel({ x: 0, y: 0, z: 0 }, true)
await sleep(2500)
await shot('runup')
key('keydown', 'KeyW')
key('keydown', 'ShiftLeft')
const out = { ramp: j.name, cine: false }
for (let k = 0; k < 60; k++) {
  await sleep(250)
  if (document.body.classList.contains('is-cinematic') && !out.cine) {
    out.cine = true
    await shot('flight')
  }
  if (lastJump.ramp >= 0) break
}
key('keyup', 'KeyW')
key('keyup', 'ShiftLeft')
await sleep(1600)
await shot('landed')
out.jump = { ...lastJump, air: Math.round(lastJump.air * 100) / 100, dist: Math.round(lastJump.dist) }
out.done = useStunts.getState().done
out.banner = document.querySelector('.mission')?.innerText.replace(/\n/g, ' | ')
return out
