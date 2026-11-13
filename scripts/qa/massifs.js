// The massifs (terrain/heightfield.ts MASSIFS) as seen from the stations nearest them: the camera at
// rover height a little out from the station, looking towards the massif's summit.
// Usage: QA_SIZE=1920,1080 node scripts/qa.mjs "http://localhost:5210/?x=skipstart" scripts/qa/massifs.js shots/massif
for (let i = 0; i < 400; i++) { if (document.querySelector('.loader.is-done')) break; await sleep(250) }
await sleep(5000)
const { chartPoint, frameAt } = await import('/src/experience/world/planet.ts')
const R = window.__rover, C = window.__cam
const views = [
  ['experience-to-northeast', [178, 91], [330, 330]],
  ['certifications-to-southwest', [256, -167], [90, -260]],
  ['contact-to-southwest', [-250, 30], [-300, -200]],
  ['education-to-north', [-79, 131], [-60, 300]],
]
for (const [name, from, to] of views) {
  const p = chartPoint(from[0], from[1])
  // Bring the rover there (the terrain and rocks stream in around it).
  const b = R.sim.current.body
  const f = frameAt(p)
  b.setTranslation({ x: p.x + f.up.x * 1.2, y: p.y + f.up.y * 1.2, z: p.z + f.up.z * 1.2 }, true)
  b.setLinvel({ x: 0, y: 0, z: 0 }, true)
  await sleep(4000)
  const tgt = chartPoint(to[0], to[1], 30)
  const dir = tgt.clone().sub(p).normalize()
  const cam = p.clone().addScaledVector(f.up, 3).addScaledVector(dir, -6)
  C.set(cam.toArray(), tgt.toArray(), true)
  await sleep(2500)
  await shot(name)
}
return 'ok'
