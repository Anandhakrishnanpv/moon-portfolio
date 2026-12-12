// GPU cost of the sky views (the mothership and its fleet, the P, overhead), for A/B runs (e.g. ?x=nofleet).
// Usage: QA_HIGHGPU=1 QA_SIZE=1920,1080 QA_ARGS=--enable-privileged-webgl-extensions node scripts/qa.mjs "http://localhost:5231/?x=skipstart,fixres,noperf" scripts/qa/skyperf.js shots/sp
for (let i = 0; i < 1800; i++) {
  if (document.querySelector('.loader.is-done')) break
  await sleep(100)
}
await sleep(2000)
const key = (t, c) => dispatchEvent(new KeyboardEvent(t, { code: c }))
key('keydown', 'Space')
await sleep(60)
key('keyup', 'Space')
await sleep(8000)
const { skyFrame } = await import('/src/experience/world/skyFrame.ts')
const { EARTH_DIR, skyDir } = await import('/src/experience/world/constants.ts')
const gpuFrameMs = () => (window.__gpu?.scene ?? 0) + (window.__gpu?.blit ?? 0)
const b = window.__rover.sim.current.body
const p = b.translation()
const up = skyFrame.frame.up.clone()
const eye = up.clone().multiplyScalar(2.2).add({ x: p.x, y: p.y, z: p.z })
const earthAz = Math.atan2(EARTH_DIR.x, -EARTH_DIR.z)
const C = window.__cam
const out = {}
for (const [name, el, daz, fov] of [['mother', 27, -52, 40], ['skywide', 30, -40, 75], ['overhead', 70, -20, 75], ['east', 36, 60, 75]]) {
  const d = skyDir((el * Math.PI) / 180, earthAz + (daz * Math.PI) / 180).applyQuaternion(skyFrame.q)
  C.fov(fov)
  C.set(eye.toArray(), eye.clone().addScaledVector(d, 100).toArray(), true)
  await sleep(3000)
  const g = []
  for (let k = 0; k < 20; k++) {
    g.push(gpuFrameMs())
    await sleep(150)
  }
  g.sort((a, b) => a - b)
  out[name] = Math.round(g[10] * 100) / 100 // (median)
}
out.calls = window.__gl?.info?.render?.calls
return out
