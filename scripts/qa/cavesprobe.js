// Quick look inside the caves (dev): straight down the lift, then a camera at a named chamber.
// Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/cavesprobe.js shots/cp
for (let i = 0; i < 3600; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
await sleep(3000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { mouthFrame } = await import('/src/experience/cave/CaveMouth.tsx')
const { useCave } = await import('/src/stores/cave.ts')
const m = mouthFrame()
const b = window.__rover.sim.current.body
const p = new THREE.Vector3(0, 1.5, -6).applyQuaternion(m.q).add(m.origin)
b.setTranslation(p, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true)
for (let i = 0; i < 300 && useCave.getState().phase !== 'below'; i++) await sleep(100)
await sleep(1500)
const lay = await import('/src/experience/cave/layout.ts')
const U = new THREE.Vector3(...lay.U0)
const C = (x, y, z) => U.clone().add(new THREE.Vector3(x, y, z)).toArray()
window.__scene.background = new THREE.Color(1, 0, 0)
const out = {}
for (const k of (window.__probe ?? ['crystal', 'heart'])) {
  const c = lay.CHAMBERS.find((c) => c.kind === k)
  const r = Math.min(c.rx, c.rz)
  window.__cam.set(C(c.x + r * 0.7, c.floor + Math.min(6, c.h * 0.35), c.z + r * 0.5), C(c.x - r * 0.3, c.floor + 2.5, c.z - r * 0.2))
  await sleep(1500)
  await shot(k)
}
return out
