// The deep sky (sky/deepSky.ts): the camera aimed at the galactic centre, along the Milky Way, and at each
// nebula, wherever they are in the sky over the start; reports each one's elevation (deg).
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(6000)
const THREE = await import('/node_modules/.vite/deps/three.js')
const { SKY } = await import('/src/experience/world/constants.ts')
const { GALACTIC_POLE, GALACTIC_CENTRE } = await import('/src/experience/sky/stars.ts')
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const { frameAt } = await import('/src/experience/world/planet.ts')
const R = window.__rover, C = window.__cam
const p = R.pose.current.position.clone()
const up = frameAt(p).up
const local = (v) => new THREE.Vector3(...SKY.toLocal(v)).normalize()
const pole = local(GALACTIC_POLE), centre = local(GALACTIC_CENTRE)
const cx = centre.clone().addScaledVector(pole, -centre.dot(pole)).normalize()
const cy = pole.clone().cross(cx)
const gal = (l, b) => cx.clone().multiplyScalar(Math.cos(l) * Math.cos(b)).addScaledVector(cy, Math.sin(l) * Math.cos(b)).addScaledVector(pole, Math.sin(b)).normalize()
const targets = { centre: gal(0, 0), band90: gal(1.6, 0), neb1: gal(0.75, 0.05), neb2: gal(2.3, -0.32), neb3: gal(-1.9, 0.75), anti: gal(3.14, 0) }
const out = {}
const eye = p.clone().addScaledVector(up, 2)
for (const [name, d] of Object.entries(targets)) {
  const w = d.clone().applyQuaternion(skyFrame.q)
  out[name] = Math.round((Math.asin(w.dot(up)) * 180) / Math.PI)
  if (out[name] < -5) continue
  C.set(eye.toArray(), eye.clone().addScaledVector(w, 50).toArray(), true)
  await sleep(1200)
  await shot(name)
}
return out
