// Mission patches (experience/collect/Patches.tsx): the rover is put 14 m from a patch, facing it; a shot
// of the patch ahead, then it drives through: the patch is picked up, the toast shows, the count goes up.
// Patch index from window.__qaPatch (default 4).
// Usage: QA_SIZE=1600,900 node scripts/qa.mjs "http://localhost:5213/?x=skipstart" scripts/qa/patch.js shots/pa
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
const { PATCHES } = await import('/src/content/patches.ts')
const { usePatches } = await import('/src/systems/collect/patches.ts')
const { chartPoint, frameAt, frameQuaternion, headingAt } = await import('/src/experience/world/planet.ts')
const i = window.__qaPatch ?? 4
const [px, pz] = PATCHES[i]
const target = chartPoint(px, pz)
const start = chartPoint(px - (window.__qaBack ?? 14), pz, 1.2)
const f = frameAt(start)
const h = headingAt(f, target.clone().sub(start))
const b = window.__rover.sim.current.body
b.setTranslation({ x: start.x, y: start.y, z: start.z }, true)
b.setRotation(frameQuaternion(f).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h)), true)
b.setLinvel({ x: 0, y: 0, z: 0 }, true)
b.setAngvel({ x: 0, y: 0, z: 0 }, true)
const before = usePatches.getState().found.length
await sleep(3000)
await shot('ahead')
key('keydown', 'KeyW')
for (let k = 0; k < 24; k++) {
  await sleep(250)
  if (usePatches.getState().found.length > before) break
}
key('keyup', 'KeyW')
await sleep(500)
await shot('found')
return { before, after: usePatches.getState().found.length, toast: document.querySelector('.collect')?.innerText.replace(/\n/g, ' ') }
