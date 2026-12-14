// The mini workers' temple (dev server): at night, drive onto the Crack's dais (the lift there), ride down to the
// Crack Foot, then visit the Hall of the Maker (the crowd at worship under the figure), a cell of the maze and
// the tunnel on to the Deep. Shots, what the stores say, GPU time.
// Usage: QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5291/?x=skipstart,noperf,fixres" scripts/qa/temple.js shots/tp
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(4000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { crackFrame, CRACK_H } = await import('/src/experience/temple/crackPlace.ts')
const { useCave } = await import('/src/stores/cave.ts')
const out = {}
const gpuFrameMs = () => (window.__gpu?.scene === undefined ? 0 : window.__gpu.scene + (window.__gpu.blit ?? 0))
const gpu = async () => { const g = []; for (let k = 0; k < 20; k++) { g.push(gpuFrameMs()); await sleep(100) } const v = g.filter((x) => x > 0); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }
// the procession: from the horn, the camera by the causeway (the clock running)
const { HORN } = await import('/src/systems/crowd/ritual.ts')
const { crackToWorld } = await import('/src/experience/temple/crackPlace.ts')
window.__clock.held = false
window.__clock.t = HORN - 2
if (!location.search.includes('noproc')) {
  await sleep(100000)
  const a = crackToWorld(16, 6, 70), b = crackToWorld(0, 4, 30)
  window.__cam.set(a.toArray(), b.toArray())
  await sleep(2000)
  out.gpuProcession = await gpu()
  out.ritual = JSON.stringify(window.__minis?.ritual)
  await shot('0-procession')
  window.__cam.release()
}
window.__clock.held = true
window.__clock.t = 900 // (the middle of the night)
const R = window.__rover
const body = () => R.sim.current.body
const f = crackFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(f.q).add(f.origin)
body().setTranslation(L(0, CRACK_H + 1.4, 6), true)
await sleep(1500)
body().setTranslation(L(0, CRACK_H + 1.4, 0), true)
body().setRotation(f.q.clone(), true)
body().setLinvel({ x: 0, y: 0, z: 0 }, true)
for (let i = 0; i < 700 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.below = useCave.getState().phase
out.gate = useCave.getState().gate
if (out.below !== 'below') { await shot('a-stuck'); return out }
await sleep(3000)
await shot('a-foot')
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
const p = R.sim.current.body.translation()
out.atFoot = Math.round(Math.hypot(p.x - U.x - lay.CRACK_FOOT.x, p.z - U.z - lay.CRACK_FOOT.z))
async function put(x, y, z, fx, fz, wait = 3000) {
  const yaw = Math.atan2(-fz, fx)
  body().setTranslation({ x: U.x + x, y: U.y + y + 1.2, z: U.z + z }, true)
  body().setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true)
  body().setLinvel({ x: 0, y: 0, z: 0 }, true)
  body().setAngvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(wait)
}
const H = lay.HALL
// the Hall: from its edge, looking in at the figure over the crowd
await put(H.x + H.rx - 6, H.floor, H.z, -1, 0, 4000)
await shot('b-hall')
out.gpuHall = await gpu()
window.__cam?.set?.([U.x + H.x + 30, U.y + H.floor + 6, U.z + H.z + 6], [U.x + H.x, U.y + H.floor + 14, U.z + H.z])
await sleep(2000)
await shot('c-hall-wide')
window.__cam?.set?.([U.x + H.x + 14, U.y + H.floor + 2, U.z + H.z + 3], [U.x + H.x + 6, U.y + H.floor + 1, U.z + H.z])
await sleep(1500)
await shot('d-crowd')
window.__cam?.release?.()
// a cell
const c = lay.CELLS[3]
await put(c.x, c.floor, c.z, 1, 0)
await shot('e-cell')
// the tunnel from the Hall on to the Deep
const t = lay.TUNNELS.find((T) => (T.a === H.id || T.b === H.id) && !lay.isTemple(lay.CHAMBERS[T.a === H.id ? T.b : T.a]))
if (t) {
  const k = Math.floor(t.path.length / 2)
  const a = t.path[k], b = t.path[k + 1]
  await put(a[0], a[1], a[2], b[0] - a[0], b[2] - a[2])
  await shot('f-tunnel')
  out.tunnel = t.path.length
}
// by day the Hall is empty
window.__clock.t = 200
await put(H.x + H.rx - 6, H.floor, H.z, -1, 0, 2500)
await shot('g-hall-day')
out.gpuHallDay = await gpu()
return out
