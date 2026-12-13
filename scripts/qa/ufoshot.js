// The classic UFO (experience/world/AlienShip.tsx): landed on its pad, shot from three sides and from low.
// Usage: node scripts/qa.mjs "http://localhost:5210/?x=skipstart,noperf" scripts/qa/ufoshot.js shots/ufo
for (let i = 0; i < 1800; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(100) }
if (!document.querySelector('.loader.is-done')) return 'stalled'
await sleep(3000)
const THREE = await import('/node_modules/.vite/deps/three.js')
window.__alien.land()
await sleep(9000)
const site = window.__alien.site
const up = site.up, g = site.ground
const side = new THREE.Vector3(1, 0, 0).applyQuaternion(site.q)
const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(site.q)
const at = (d, s, h) => g.clone().addScaledVector(fwd, d).addScaledVector(side, s).addScaledVector(up, h).toArray()
const look = at(0, 0, 4)
const W = window.__cam
window.__camera.up.copy(up) // (the moon is round: the camera's up is the ground's here)
document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible' // (no HUD)
for (const [n, p] of [['front', at(30, 8, 6)], ['side', at(4, 30, 4)], ['low', at(14, -10, 1.6)], ['high', at(-28, 18, 18)]]) {
  W.set(p, look)
  await sleep(1800)
  await shot(n)
}
W.release()
window.__camera.up.set(0, 1, 0)
document.body.style.visibility = ''
return 'ok'
