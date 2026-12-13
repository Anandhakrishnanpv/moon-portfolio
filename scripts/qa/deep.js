// The Deep, below (dev server): ride the lift down, then visit a tunnel, a veil (closed), the three keystones
// (each wakes), the veil again (open) and the hologram machine at the Heart (the message starts). Shots of each,
// what the store says, the frame rate there.
// Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/deep.js shots/dp
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { mouthFrame } = await import('/src/experience/cave/CaveMouth.tsx')
const { useCave } = await import('/src/stores/cave.ts')
const { useMaze } = await import('/src/stores/maze.ts')
const out = {}
const R = window.__rover
const body = () => R.sim.current.body
const m = mouthFrame()
const L = (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(m.q).add(m.origin)
body().setTranslation(L(0, 1.2, -5.5), true)
body().setRotation(m.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)), true)
R.sim.current.state.reset = true
for (let i = 0; i < 600 && useCave.getState().phase !== 'below'; i++) await sleep(100)
out.below = useCave.getState().phase
await sleep(2500)
await shot('a-foot')
const lay = await import('/src/experience/cave/layout.ts')
const mz = await import('/src/experience/cave/maze.ts')
const U = new THREE.Vector3(...lay.U0)
/** Puts the rover at (x, y, z) in the cave frame, facing (fx, fz). */
async function put(x, y, z, fx, fz, wait = 2500) {
  const yaw = Math.atan2(-fz, fx)
  body().setTranslation({ x: U.x + x, y: U.y + y + 1.2, z: U.z + z }, true)
  body().setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), true)
  body().setLinvel({ x: 0, y: 0, z: 0 }, true)
  body().setAngvel({ x: 0, y: 0, z: 0 }, true)
  window.__cam?.release?.()
  await sleep(wait)
}
const fps = async (ms = 1500) => { let n = 0; const t0 = performance.now(); await new Promise((res) => { const f = () => { n++; performance.now() - t0 < ms ? requestAnimationFrame(f) : res() }; requestAnimationFrame(f) }); return Math.round((n * 1000) / ms) }
// a tunnel
const t = lay.TUNNELS[lay.ARRIVAL.links[0]]
const p = t.path[3], q = t.path[4]
await put(p[0], p[1], p[2], q[0] - p[0], q[2] - p[2])
await shot('b-tunnel')
out.fpsTunnel = await fps()
// a veil, closed
const v = mz.VEILS[0]
await put(v.p[0] + Math.sin(v.yaw) * 16, v.p[1], v.p[2] + Math.cos(v.yaw) * 16, -Math.sin(v.yaw), -Math.cos(v.yaw))
await shot('c-veil-closed')
// the keystones
for (let i = 0; i < 3; i++) {
  const c = mz.KEY_CHAMBERS[i]
  const k = mz.keyStonePos(c)
  const back = [c.x - k[0], c.z - k[2]]
  const d = Math.hypot(...back) || 1
  await put(k[0] + (back[0] / d) * 13, k[1], k[2] + (back[1] / d) * 13, -back[0] / d, -back[1] / d, 3000)
  if (i === 0) out.caption0 = useMaze.getState().caption
  await shot('d-key' + i)
}
out.awake = useMaze.getState().awake
await put(v.p[0] + Math.sin(v.yaw) * 16, v.p[1], v.p[2] + Math.cos(v.yaw) * 16, -Math.sin(v.yaw), -Math.cos(v.yaw), 3500)
await shot('e-veil-open')
// the Heart: the machine from the hall
await put(0, 0, 34, 0, -1, 4000)
out.captionHeart = useMaze.getState().caption
out.speaking = typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking
await shot('f-heart')
out.fpsHeart = await fps()
await put(22, 0, -18, -22, 18, 2500)
await shot('g-heart2')
return out
